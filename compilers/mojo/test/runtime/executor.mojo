from native.allocation import Allocation
from native.loop import Entry, Executor, reserve_executor
from std.atomic import Atomic
from std.memory import ArcPointer
from std.os import abort
from tsonic_runtime.fault import Failure


@fieldwise_init
struct Retire(Entry):
    var calls: ArcPointer[Atomic[Int32]]
    var id: Allocation[Int32, Int32]

    def invoke(deinit self, executor: Executor) raises Failure:
        expect_closed(executor)
        _ = self.calls[].fetch_add(1)
        _ = self.id.take()
        _ = self.id.release()


@fieldwise_init
struct Callback(Movable):
    var executor: Executor

    def invoke(self) raises Failure -> Int32:
        var slot = reserve_executor[Int32, Int32](None, 17, self.executor)
        var current = slot.current()
        if not current:
            abort("callback lost the driver's slot")
        return current.value().value()

    def end(deinit self):
        _ = self.executor^


def expect_closed(executor: Executor):
    try:
        _ = reserve_executor[Int32, Int32](None, 17, executor)
        abort("admission after close")
    except failure:
        if failure.text != "The executor has closed":
            abort("wrong refusal after close")


def close_driver(var driver: Executor) raises Failure:
    driver.close()
    driver.close()


def exercise() raises Failure:
    var driver = Executor()
    var calls = ArcPointer(Atomic[Int32](0))
    var pending = reserve_executor[Int32, Int32](None, 17, driver)
    var id = Allocation[Int32, Int32](0, 42)
    pending^.publish(id, Retire(calls.copy(), id))
    var first = Callback(driver.retained())
    var never = Callback(driver.retained())
    var last = Callback(driver.retained())
    var moved = driver^
    never^.end()
    if first.invoke() != 42 or calls[].load() != 0:
        abort("moving the driver or ending a callback closed the slot")
    close_driver(moved^)
    if calls[].load() != 1:
        abort("driver must close once with both callbacks retained")
    first^.end()
    # The driver and all other handles are gone. Admission must still
    # report the original closed state, before touching the retired slot.
    try:
        _ = last.invoke()
        abort("late callback used a retired slot")
    except failure:
        if failure.text != "The executor has closed":
            raise failure^
    last^.end()
    if calls[].load() != 1:
        abort("last release ran an end twice")


def main():
    try:
        exercise()
    except failure:
        abort(failure.text)
    print("retained executor closed once")
