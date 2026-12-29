# Close an outstanding chain bottom up. The controls also exercise caller-owned frame storage.
from std.sys import exit
from tsonic_runtime.block import Address, addressof
from tsonic_runtime.fault import Failure
from tsonic_runtime.frame import (
    Base, Step, Suspended, closeframe, endframe, headat, makeframe, runframe,
    stepends, stepitem, takeitem,
)
from tsonic_runtime.loop import Loop
from tsonic_runtime.place import Space


def check(ok: Bool, what: String):
    if not ok:
        print("wrong:", what)
        exit(1)


comptime Trace = Pointer[List[Int], MutUntrackedOrigin]


@fieldwise_init
struct Chain(Suspended):
    var base: Base[Optional[Int]]
    var trace: Trace
    var number: Int

    def step(mut self, mut loop: Loop) raises Failure -> Step:
        if not self.base.head.closing:
            self.base.value.fill(None)
            return stepitem
        if self.base.value.there():
            _ = self.base.value.take()
            self.trace[].append(0)
        if self.base.head.failure:
            var earlier = self.base.head.failure.take()
            check(earlier.text == "first", "error delivered to FailedEnd")
            self.trace[].append(-self.number)
            if self.number == 3:
                raise Failure("last", "closed")
            raise earlier^
        self.trace[].append(self.number)
        if self.number == 1:
            raise Failure("first", "closed")
        return stepends

    def drop(mut self, mut loop: Loop) raises Failure:
        check(self.base.value.there(), "only a full answer can end")
        _ = self.base.value.take()
        self.trace[].append(99)


def step(at: Address, mut loop: Loop):
    runframe[Chain](at, loop)


def close(at: Address, mut loop: Loop) raises Failure:
    closeframe[Chain](at, loop)


def deep(mut loop: Loop, trace: Trace, count: Int):
    var at = makeframe(Chain(Base[Optional[Int]](), trace, 4), 1)
    for i in range(1, count):
        var parent = makeframe(Chain(Base[Optional[Int]](), trace, 4 + i), 1)
        headat(parent).inner = at
        headat(at).waiter = parent
        at = parent
    loop.queue(at)
    try:
        endframe(at, loop)
        check(not loop.turn(), "no queued parent remains")
    except failure:
        check(False, failure.text)
    check(len(trace[]) == count, "each frame ended once")
    for i in range(count):
        check(trace[][i] == 4 + i, "child first")
    trace[].clear()


def failed(mut loop: Loop, trace: Trace):
    var at = makeframe(Chain(Base[Optional[Int]](), trace, 1), 1)
    for i in range(2, 4):
        var parent = makeframe(Chain(Base[Optional[Int]](), trace, i), 1)
        headat(parent).inner = at
        at = parent
    try:
        endframe(at, loop)
        check(False, "lost error")
    except failure:
        check(failure.text == "last" and trace[] == [1, -2, -3], "failed child and parent")
    trace[].clear()


def fixed(mut loop: Loop, trace: Trace) raises Failure:
    var slot = Space[Chain]()
    for i in range(4, 7):
        var at = makeframe(Chain(Base[Optional[Int]](), trace, i), 1, slot.value.unsafe_ptr().unsafe_origin_cast[MutUnsafeAnyOrigin]())
        check(at == addressof(slot.at()), "in place")
        runframe[Chain](at, loop)
        if i == 4:
            check(not takeitem[Optional[Int]](at), "an absent item occupies its home")
        if i == 6:
            headat(at).ended = True
        endframe(at, loop)
    check(trace[] == [4, 0, 5, 99], "claim, unclaimed yield, unread result")
    _ = slot^


def main() raises:
    var trace = List[Int]()
    var at = Pointer(to=trace).unsafe_origin_cast[MutUntrackedOrigin]()
    var loop = Loop(step, close)
    try:
        deep(loop, at, 50000)
        failed(loop, at)
        try:
            fixed(loop, at)
        finally:
            loop^.end()
    except failure:
        raise Error(failure.text)
    _ = trace^
    print("50000 frames, close failures and fixed homes")
