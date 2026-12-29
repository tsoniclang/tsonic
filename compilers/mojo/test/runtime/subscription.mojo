from std.memory import ArcPointer
from tsonic_runtime.frame import Delivery, Wake, Subscription, subscribed, runframe, closeframe, endframe, headat, taketask, pollframe
from tsonic_runtime.block import Address, addressof, placeat
from tsonic_runtime.fault import Failure


@fieldwise_init
struct Owner(Movable):
    var calls: ArcPointer[List[Int]]


@fieldwise_init
struct Stop(Movable, not Deinitable else "must retire"):
    var delivery: ArcPointer[Delivery]

    def finish(deinit self, loop: Owner, cancel: Bool) raises Failure:
        loop.calls[].append(Int(cancel))
        if cancel:
            self.delivery[].accept(Failure("revoked", "close"))


def retire(var stop: Stop, loop: Owner, cancel: Bool) raises Failure:
    stop^.finish(loop, cancel)


def wake(at: Address) raises Failure:
    placeat[Int](at) += 1


def poll(at: Address, loop: Owner):
    runframe[Subscription[Owner, Stop]](at, loop)


def close(at: Address, loop: Owner) raises Failure:
    closeframe[Subscription[Owner, Stop]](at, loop)


def main() raises:
    var owner = Owner(ArcPointer(List[Int]()))
    var count = 0
    try:
        for i in range(4):
            var state = ArcPointer(Delivery())
            var task = subscribed(1, state, Stop(state.copy()), retire)
            var at = task^.leave()
            headat(at).wake = Wake(addressof(count), wake)
            if pollframe(at, owner, poll):
                raise Failure("early poll", "test")
            if i == 0:
                endframe(at, owner, close)
            else:
                if i == 1:
                    state[].accept(None)
                else:
                    state[].accept(Failure("delivered", "test"))
                state[].accept(Failure("duplicate", "test"))
                if i == 3:
                    endframe(at, owner, close)
                else:
                    if not pollframe(at, owner, poll):
                        raise Failure("not ready", "test")
                    try:
                        taketask[NoneType](at, owner, close)
                        if i == 2:
                            raise Failure("missing failure", "test")
                    except error:
                        if i != 2 or error.text != "delivered":
                            raise error^
            state[].accept(Failure("late", "test"))
        if count != 3 or owner.calls[] != [1, 0, 0, 0]:
            raise Failure("stop or wake count", "test")
    except error:
        raise Error(error.text)
    print("three wakes, one revoked and three consumed stops")
