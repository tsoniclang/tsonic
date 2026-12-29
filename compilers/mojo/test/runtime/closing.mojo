# Close an outstanding chain bottom up. The controls also exercise caller-owned frame storage.
from std.sys import exit
from tsonic_runtime.block import Address, addressof
from tsonic_runtime.fault import Failure
from tsonic_runtime.frame import (
    Base, Step, Suspended, closeframe, endframe, headat, makeframe, runframe,
    stepends, stepitem, stepwaits, takeitem, framecell, waits, Task, received, pollframe, taketask,
)
from std.memory import ArcPointer
from tsonic_runtime.place import Space


def check(ok: Bool, what: String):
    if not ok:
        print("wrong:", what)
        exit(1)


comptime Trace = ArcPointer[List[Int]]


@fieldwise_init
struct TestExecutor(Movable):
    var ready: Bool
    var ended: ArcPointer[List[UInt32]]


struct Call(Suspended):
    comptime Executor = TestExecutor
    comptime StepInput = TestExecutor
    var base: Base[UInt32]
    var index: UInt32

    def __init__(out self, index: UInt32):
        self.base = Base[UInt32]()
        self.index = index

    def step(mut self, loop: Self.Executor) raises Failure -> Step:
        ref head = self.base.head
        if head.closing:
            loop.ended[].append(self.index)
            return stepends
        if self.index == 0:
            if not loop.ready:
                return stepwaits
            self.base.value.fill(1)
        else:
            var value = received[UInt32, Call](head, loop, close)
            self.base.value.fill(value + 1)
        return stepends

    def drop(mut self, loop: Self.Executor) raises Failure:
        loop.ended[].append(self.index)
        _ = self.base.value.take()


def step(at: Address, loop: TestExecutor):
    runframe[Call](at, loop)


def close(at: Address, loop: TestExecutor) raises Failure:
    closeframe[Call](at, loop)


def chain(depth: Int) -> Address:
    var child = makeframe(Call(0), 1)
    for i in range(1, depth):
        var parent = makeframe(Call(UInt32(i)), 1)
        ref head = headat(parent)
        head.inner = child
        _ = waits(head, 1)
        child = parent
    return child


@fieldwise_init
struct Chain(Suspended):
    comptime Executor = TestExecutor
    comptime StepInput = TestExecutor
    var base: Base[Optional[Int]]
    var trace: Trace
    var number: Int

    def step(mut self, loop: TestExecutor) raises Failure -> Step:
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

    def drop(mut self, loop: TestExecutor) raises Failure:
        check(self.base.value.there(), "only a full answer can end")
        _ = self.base.value.take()
        self.trace[].append(99)


def closeChain(at: Address, loop: TestExecutor) raises Failure:
    closeframe[Chain](at, loop)


def deep(loop: TestExecutor, trace: Trace, count: Int):
    var at = makeframe(Chain(Base[Optional[Int]](), trace.copy(), 4), 1)
    for i in range(1, count):
        var parent = makeframe(Chain(Base[Optional[Int]](), trace.copy(), 4 + i), 1)
        headat(parent).inner = at
        headat(at).waiter = parent
        at = parent
    try:
        endframe(at, loop, closeChain)
    except failure:
        check(False, failure.text)
    check(len(trace[]) == count, "each frame ended once")
    for i in range(count):
        check(trace[][i] == 4 + i, "child first")
    trace[].clear()


def failed(loop: TestExecutor, trace: Trace):
    var at = makeframe(Chain(Base[Optional[Int]](), trace.copy(), 1), 1)
    for i in range(2, 4):
        var parent = makeframe(Chain(Base[Optional[Int]](), trace.copy(), i), 1)
        headat(parent).inner = at
        at = parent
    try:
        endframe(at, loop, closeChain)
        check(False, "lost error")
    except failure:
        check(failure.text == "last" and trace[] == [1, -2, -3], "failed child and parent")
    trace[].clear()


def fixed(loop: TestExecutor, trace: Trace) raises Failure:
    var slot = Space[Chain]()
    for i in range(4, 7):
        var at = makeframe(Chain(Base[Optional[Int]](), trace.copy(), i), 1, framecell(slot))
        check(at == addressof(slot.at()), "in place")
        runframe[Chain](at, loop)
        if i == 4:
            check(not takeitem[Optional[Int]](at), "an absent item occupies its home")
        if i == 6:
            headat(at).ended = True
        endframe(at, loop, closeChain)
    check(trace[] == [4, 0, 5, 99], "claim, unclaimed yield, unread result")
    _ = slot^


def main() raises:
    var depth = 50000
    var loop = TestExecutor(False, ArcPointer(List[UInt32]()))
    var trace = Trace(List[Int]())
    try:
        deep(loop, trace, depth)
        failed(loop, trace)
        fixed(loop, trace)
        var first = chain(depth)
        check(not pollframe(first, loop, step), "a suspended child cannot deliver")
        loop.ready = True
        check(pollframe(first, loop, step), "delivery reaches the root")
        check(taketask[UInt32](first, loop, close) == UInt32(depth), "one delivery per frame")
        check(len(loop.ended[]) == 0, "claimed values cannot be released again")
        var second = chain(depth)
        Task[UInt32](second).release(loop, close)
        check(len(loop.ended[]) == depth, "one close per frame")
        for i in range(depth):
            check(loop.ended[][i] == UInt32(i), "cancel from leaf to root")
        var third = chain(1)
        step(third, loop)
        endframe(third, loop, close)
        check(len(loop.ended[]) == depth + 1 and loop.ended[][depth] == 0, "unclaimed result")
    except failure:
        raise Error(failure.text)
    print("50000 frames delivered and closed, failures and fixed homes")
