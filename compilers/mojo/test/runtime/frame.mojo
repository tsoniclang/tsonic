# Frames written by hand in the form of the generated ones: tasks, sequences, closing.
from tsonic_runtime.block import Address
from tsonic_runtime.fault import Failure
from tsonic_runtime.frame import (
    AsyncSequence, Base, Keep, Step, Stepped, Suspended, Task, arrived, asks, closeframe,
    endsequence, headat, makeframe, nextitem, pollframe, taketask,
    received, runframe, stepends, stepitem, stepwaits, takeitem, waits,
)
from std.memory import ArcPointer


@fieldwise_init
struct Owner(Movable):
    var discarded: ArcPointer[Int]


struct Signal(Suspended):
    comptime Executor = Owner
    comptime StepInput = Owner
    var base: Base[NoneType]

    def __init__(out self):
        self.base = Base[NoneType]()

    def step(mut self, loop: Owner) raises Failure -> Step:
        if not self.base.head.closing:
            self.base.value.fill(None)
        return stepends

    def drop(mut self, loop: Owner) raises Failure:
        _ = self.base.value.take()
        loop.discarded[] += 1


struct Mark(Movable, not Deinitable else "planned"):
    var name: String

    def __init__(out self, var name: String):
        self.name = name^

    def release(deinit self):
        print("end", self.name)


# async function pause(name: string): Task<string> { const m = new Mark(name); await sleep(1); return name + "!"; }
struct Pause(Suspended):
    comptime Executor = Owner
    comptime StepInput = Owner
    var base: Base[String]
    var name: Keep[String]
    var m: Keep[Mark]

    def __init__(out self):
        self.base = Base[String]()
        self.name = Keep[String]()
        self.m = Keep[Mark]()

    def step(mut self, loop: Owner) raises Failure -> Step:
        return pausestep(self, loop)


def pausestep(mut self: Pause, loop: Owner) raises Failure -> Step:
    var resume = self.base.head.state
    if resume == 0:
        self.m.fill(Mark(self.name.at()))
        self.base.head.inner = makeframe(Signal(), 1)
        resume = 1
    if resume == 1:
        if self.base.head.closing:
            self.m.take().release()
            return stepends
        if waits(self.base.head, 1):
            return stepwaits
    try:
        received[NoneType](self.base.head, loop, closeframes)
    except failure:
        self.m.take().release()
        raise failure^
    var result = self.name.at() + "!"
    self.m.take().release()
    self.base.value.fill(result^)
    return stepends


def pause(loop: Owner, var name: String) -> Task[String]:
    var frame = Pause()
    frame.name.fill(name^)
    var at = makeframe(frame^, 2)
    runframe[Pause](at, loop)
    return Task[String](at)


# async function* names(n: int32): AsyncSequence<string> { for (let i = 0; i < n; i += 1) yield await pause("n"); }
struct Names(Suspended):
    comptime Executor = Owner
    comptime StepInput = Owner
    var base: Base[String]
    var n: Keep[Int32]
    var i: Keep[Int32]

    def __init__(out self):
        self.base = Base[String]()
        self.n = Keep[Int32]()
        self.i = Keep[Int32]()

    def step(mut self, loop: Owner) raises Failure -> Step:
        var resume = self.base.head.state
        if resume == 0:
            self.base.head.state = 1
            return stepwaits
        if resume == 1:
            if self.base.head.closing:
                return stepends
            resume = 0
        if resume == 0:
            self.i.fill(0)
        while True:
            if resume == 0:
                if not self.i.at() < self.n.at():
                    break
                self.base.head.inner = pause(loop, "n").leave()
                resume = 2
            if resume == 2:
                if self.base.head.closing:
                    return stepends
                if waits(self.base.head, 2):
                    return stepwaits
                resume = 0
            if resume == 0:
                self.base.value.fill(received[String](self.base.head, loop, closeframes))
                self.base.head.state = 3
                return stepitem
            if resume == 3:
                if self.base.head.closing:
                    print("closed at", self.i.at())
                    return stepends
                resume = 0
            self.i.at() += 1
        return stepends


def names(loop: Owner, n: Int32) -> AsyncSequence[String]:
    var frame = Names()
    frame.n.fill(n)
    var at = makeframe(frame^, 3)
    runframe[Names](at, loop)
    return AsyncSequence[String](at)


# async function all(n: int32, stop: int32): Task<int32> { let c = 0; for await (const x of names(n)) { c += 1; if (c === stop) break; } return c; }
struct All(Suspended):
    comptime Executor = Owner
    comptime StepInput = Owner
    var base: Base[Int32]
    var n: Keep[Int32]
    var stop: Keep[Int32]
    var c: Keep[Int32]
    var rows: Keep[AsyncSequence[String]]

    def __init__(out self):
        self.base = Base[Int32]()
        self.n = Keep[Int32]()
        self.stop = Keep[Int32]()
        self.c = Keep[Int32]()
        self.rows = Keep[AsyncSequence[String]]()

    def step(mut self, loop: Owner) raises Failure -> Step:
        var resume = self.base.head.state
        if resume == 0:
            self.c.fill(0)
            self.rows.fill(names(loop, self.n.at()))
        while True:
            if resume == 0:
                asks(self.base.head, self.rows.take().leave(), loop, stepframes)
                resume = 1
            if resume == 1:
                if self.base.head.closing:
                    return stepends
                if waits(self.base.head, 1):
                    return stepwaits
                resume = 0
            var found = arrived(self.base.head, loop, closeframes)
            if found is None:
                break
            var item = found.take()
            self.rows.fill(AsyncSequence[String](item))
            var x = takeitem[String](item)
            print(x)
            self.c.at() += 1
            if self.c.at() == self.stop.at():
                self.rows.take().release(loop, closeframes)
                break
        self.base.value.fill(self.c.at())
        return stepends


def all(loop: Owner, n: Int32, stop: Int32) -> Task[Int32]:
    var frame = All()
    frame.n.fill(n)
    frame.stop.fill(stop)
    var at = makeframe(frame^, 4)
    runframe[All](at, loop)
    return Task[Int32](at)


struct Item(Movable):
    var releases: ArcPointer[Int]

    def __init__(out self, releases: ArcPointer[Int]):
        self.releases = releases.copy()

    def __deinit__(deinit self):
        self.releases[] += 1


struct Waiting(Stepped):
    var base: Base[Item]
    var releases: ArcPointer[Int]

    def __init__(out self, releases: ArcPointer[Int]):
        self.base = Base[Item]()
        self.releases = releases.copy()

    def step(mut self) raises Failure -> Step:
        if self.base.head.closing:
            return stepends
        self.base.value.fill(Item(self.releases))
        return stepitem


struct Count(Stepped):
    var base: Base[Int]
    var i: Keep[Int]

    def __init__(out self):
        self.base = Base[Int]()
        self.i = Keep[Int]()

    def step(mut self) raises Failure -> Step:
        if self.base.head.closing:
            print("closed", self.i.at())
            return stepends
        if self.base.head.state == 0:
            self.i.fill(0)
        self.i.at() += 1
        if self.i.at() == 4:
            return stepends
        self.base.value.fill(self.i.at() * 10)
        self.base.head.state = 1
        return stepitem


def stepframes(at: Address, loop: Owner):
    var number = headat(at).number
    if number == 1:
        runframe[Signal](at, loop)
    elif number == 2:
        runframe[Pause](at, loop)
    elif number == 3:
        runframe[Names](at, loop)
    else:
        runframe[All](at, loop)


def closeframes(at: Address, loop: Owner) raises Failure:
    var number = headat(at).number
    if number == 1:
        closeframe[Signal](at, loop)
    elif number == 2:
        closeframe[Pause](at, loop)
    elif number == 3:
        closeframe[Names](at, loop)
    else:
        closeframe[All](at, loop)


def finish[T: Movable](var task: Task[T], loop: Owner) raises Failure -> T:
    var root = task^.leave()
    while not pollframe(root, loop, stepframes):
        pass
    return taketask[T](root, loop, closeframes)


def main() raises:
    var loop = Owner(ArcPointer(0))
    try:
        # Deliver the child, then close while the parent still waits for its turn.
        var queued = pause(loop, "queued")
        var child = headat(queued.at).inner.value()
        stepframes(child, loop)
        var linked = headat(child).waiter.value() == queued.at
        var ready = headat(child).answered and not headat(queued.at).answered
        queued^.release(loop, closeframes)
        if not linked or not ready or loop.discarded[] != 1:
            raise Failure("cancel a delivered child before resumption", "queued")
        if finish(pause(loop, "a"), loop) != "a!":
            raise Failure("lost task value", "pause")
        if finish(all(loop, 3, 9), loop) != 3 or finish(all(loop, 3, 2), loop) != 2:
            raise Failure("sequence length or early stop", "all")
        pause(loop, "b").release(loop, closeframes)
        all(loop, 3, 1).release(loop, closeframes)
        names(loop, 3).release(loop, closeframes)
        var at = makeframe(Count(), 0)
        while True:
            var found = nextitem[Count](at)
            if found is None:
                break
            print(takeitem[Int](found.take()))
        var other = makeframe(Count(), 0)
        _ = nextitem[Count](other)
        print(takeitem[Int](other))
        endsequence[Count](other)
        var releases = ArcPointer(0)
        var pending = makeframe(Waiting(releases), 0)
        if nextitem[Waiting](pending) is None or releases[] != 0:
            raise Failure("the item was not waiting", "untaken")
        endsequence[Waiting](pending)
        if releases[] != 1:
            raise Failure("the untaken item must end once", "untaken")
    except failure:
        raise Error(failure.text)
