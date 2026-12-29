from native.loop import Executor
from native.threads import Body, Group, scope
from tsonic_runtime.fault import Failure
from tsonic_runtime.task import Outcome, Transfer
from std.atomic import Atomic
from std.memory import ArcPointer
from std.os import abort


@fieldwise_init
struct Worker(Transfer):
    comptime Result = NoneType
    var position: Int
    var finished: ArcPointer[Atomic[Int32]]

    def run(deinit self) -> Outcome[NoneType]:
        if self.position == 0:
            # Make the first registered failure finish last.
            while self.finished[].load() < 2:
                pass
        _ = self.finished[].fetch_add(1)
        if self.position == 2:
            return Outcome[NoneType](None)
        var message = "first" if self.position == 0 else "second"
        return Outcome[NoneType](failure=Failure(message, "worker"))


@fieldwise_init
struct ScopeBody(Body):
    var finished: ArcPointer[Atomic[Int32]]

    def invoke(self, executor: Executor, group: Group) raises Failure:
        group.spawn(Worker(0, self.finished))
        try:
            group.spawn(Worker(1, self.finished))
            group.spawn(Worker(2, self.finished))
        except failure:
            # A creation failure must also release the first worker.
            _ = self.finished[].fetch_add(2)
            raise failure^
        raise Failure("body", "scope")


def main():
    var executor = Executor()
    var first = ArcPointer(Atomic[Int32](0))
    var body = ScopeBody(first)
    try:
        scope(executor, body)
        abort("scope returned successfully")
    except failure:
        if failure.text != "first" or body.finished[].load() != 3:
            abort("scope selected a failure before all joins")
    try:
        executor.close()
    except failure:
        abort(failure.text)
    print("3 workers joined, first failure by registration")
