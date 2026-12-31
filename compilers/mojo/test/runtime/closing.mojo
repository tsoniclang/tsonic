# Close an outstanding chain bottom up. The controls also exercise caller-owned frame storage.
from std.sys import exit
from tsonic_runtime.block import Address, addressof
from tsonic_runtime.fault import Failure
from tsonic_runtime.frame import (
    Root, rootrights, retainroot, backgroundroot, pollroot, endroot,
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
        if not self.base.value.there():
            check(Bool(self.base.head.failure), "only a failed task can have no result")
            return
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


def notice(trace: Trace) raises Failure:
    trace[].append(10)


def dropnotice(var trace: Trace) raises Failure:
    trace[].append(11)


def cancel(var trace: Trace, loop: TestExecutor, active: Bool) raises Failure:
    trace[].append(12 if active else 13)
    if active and not loop.ready:
        raise Failure("stop", "revoke")


def refused(loop: TestExecutor) raises Failure:
    var first = Task[UInt32](chain(2))
    var unused = first^.refused(loop, close, Failure("refused", "admit"))
    unused^.release(loop, close)
    check(loop.ended[] == [UInt32(0), 1], "unread refusal closes the child and parent once")
    loop.ended[].clear()
    var second = Task[UInt32](chain(1))
    var taken = second^.refused(loop, close, Failure("refused", "admit"))
    try:
        _ = taketask[UInt32](taken^.takeover(loop, close), loop, close)
        check(False, "refusal lost at await")
    except failure:
        check(failure.text == "refused", "retained failure")
    check(loop.ended[] == [UInt32(0)], "read refusal closes once")
    loop.ended[].clear()
    var trace = Trace(List[Int]())
    var at = makeframe(Chain(Base[Optional[Int]](), trace.copy(), 1), 1)
    var pending = Task[Optional[Int]](at)
    var replaced = pending^.refused(loop, closeChain, Failure("refused", "admit"))
    try:
        _ = taketask[Optional[Int]](replaced^.takeover(loop, closeChain), loop, closeChain)
        check(False, "failed release did not replace refusal")
    except failure:
        check(failure.text == "first" and trace[] == [1], "release replaces refusal")


def registered(mut loop: TestExecutor) raises Failure:
    var trace = Trace(List[Int]())
    var root = ArcPointer(Root(True))
    var rights = rootrights(root, trace.copy(), notice, dropnotice, cancel)
    var task = retainroot(Task[UInt32](chain(2)), rights^, trace.copy())
    check(not task.unclaimed(), "no second retained registration")
    var at = task^.takeover(loop, close)
    check(headat(at).failure and not root[].active, "failed revoke is an outcome")
    Task[UInt32](at).release(loop, close)
    endroot(root, loop, close)
    check(loop.ended[] == [UInt32(0), 1] and trace[] == [11, 12], "release after failed revoke")
    loop.ended[].clear()
    trace[].clear()
    loop.ready = True
    var owner = ArcPointer(Root(True))
    var waiting = rootrights(owner, trace.copy(), notice, dropnotice, cancel)
    var value = retainroot(Task[UInt32](chain(1)), waiting^, trace.copy())
    try:
        check(pollroot(owner, loop, step).value(), "completion of retained work")
        endroot(owner, loop, close)
        endroot(owner, loop, close)
    except failure:
        value^.release(loop, close)
        raise failure^
    check(taketask[UInt32](value^.takeover(loop, close), loop, close) == 1, "retained outcome survives retirement")
    check(trace[] == [11, 13] and not loop.ended[], "retire the rights once without stopping")
    trace[].clear()
    var background = ArcPointer(Root(False))
    var active = rootrights(background, trace.copy(), notice, dropnotice, cancel)
    var stop = backgroundroot(chain(2), active^, trace.copy())
    endroot(background, loop, close)
    endroot(background, loop, close)
    check(pollroot(background, loop, step).value(), "a late callback cannot reach the old chain")
    check(stop[] == [11] and loop.ended[] == [UInt32(0), 1], "background stop closes both frames once")
    loop.ended[].clear()
    loop.ready = False


def main() raises:
    var depth = 50000
    var loop = TestExecutor(False, ArcPointer(List[UInt32]()))
    var trace = Trace(List[Int]())
    try:
        refused(loop)
        registered(loop)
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
