# Frames written by hand in the form of the generated ones: tasks, sequences, closing.
from tsonic_runtime.block import Address, placeat
from tsonic_runtime.fault import Failure
from tsonic_runtime.frame import (
    Answer, AsyncSequence, Base, Keep, Step, Stepped, Suspended, Task, answers, arrived, asks, closed, closeframe, endsequence, finish, makeframe, nextitem,
    received, runframe, stepends, stepitem, stepwaits, takeitem, waits,
)
from tsonic_runtime.loop import Loop, endprogram


struct Mark(Movable, not Deinitable else "planned"):
    var name: String

    def __init__(out self, var name: String):
        self.name = name^

    def release(deinit self):
        print("end", self.name)


# async function pause(name: string): Task<string> { const m = new Mark(name); await sleep(1); return name + "!"; }
struct Pause(Suspended):
    var base: Base[String]
    var name: Keep[String]
    var m: Keep[Mark]

    def __init__(out self):
        self.base = Base[String]()
        self.name = Keep[String]()
        self.m = Keep[Mark]()

    def step(mut self, mut loop: Loop) raises Failure -> Step:
        return pausestep(self, loop)


def pausestep(mut self: Pause, mut loop: Loop) raises Failure -> Step:
    var resume = self.base.head.state
    if resume == 0:
        self.m.fill(Mark(self.name.at()))
        self.base.head.inner = answers[NoneType](1, loop.sleep(1_000_000), loop, "p:1:1").leave()
        resume = 1
    if resume == 1:
        if self.base.head.closing:
            self.m.take().release()
            raise closed()
        if waits(self.base.head, 1):
            return stepwaits
    try:
        received[NoneType](self.base.head, loop)
    except failure:
        self.m.take().release()
        raise failure^
    var result = self.name.at() + "!"
    self.m.take().release()
    self.base.value.fill(result^)
    return stepends


def pause(mut loop: Loop, var name: String) -> Task[String]:
    var frame = Pause()
    frame.name.fill(name^)
    var at = makeframe(frame^, 2)
    runframe[Pause](at, loop)
    return Task[String](at)


# async function* names(n: int32): AsyncSequence<string> { for (let i = 0; i < n; i += 1) yield await pause("n"); }
struct Names(Suspended):
    var base: Base[String]
    var n: Keep[Int32]
    var i: Keep[Int32]

    def __init__(out self):
        self.base = Base[String]()
        self.n = Keep[Int32]()
        self.i = Keep[Int32]()

    def step(mut self, mut loop: Loop) raises Failure -> Step:
        var resume = self.base.head.state
        if resume == 0:
            self.base.head.state = 1
            return stepwaits
        if resume == 1:
            if self.base.head.closing:
                raise closed()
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
                    raise closed()
                if waits(self.base.head, 2):
                    return stepwaits
                resume = 0
            if resume == 0:
                self.base.value.fill(received[String](self.base.head, loop))
                self.base.head.state = 3
                return stepitem
            if resume == 3:
                if self.base.head.closing:
                    print("closed at", self.i.at())
                    raise closed()
                resume = 0
            self.i.at() += 1
        return stepends


def names(mut loop: Loop, n: Int32) -> AsyncSequence[String]:
    var frame = Names()
    frame.n.fill(n)
    var at = makeframe(frame^, 3)
    runframe[Names](at, loop)
    return AsyncSequence[String](at)


# async function all(n: int32, stop: int32): Task<int32> { let c = 0; for await (const x of names(n)) { c += 1; if (c === stop) break; } return c; }
struct All(Suspended):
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

    def step(mut self, mut loop: Loop) raises Failure -> Step:
        var resume = self.base.head.state
        if resume == 0:
            self.c.fill(0)
            self.rows.fill(names(loop, self.n.at()))
        while True:
            if resume == 0:
                asks(self.base.head, self.rows.take().leave(), loop)
                resume = 1
            if resume == 1:
                if self.base.head.closing:
                    raise closed()
                if waits(self.base.head, 1):
                    return stepwaits
                resume = 0
            var found = arrived(self.base.head, loop)
            if found is None:
                break
            self.rows.fill(AsyncSequence[String](found.unsafe_value()))
            var x = takeitem[String](found.unsafe_value())
            print(x)
            self.c.at() += 1
            if self.c.at() == self.stop.at():
                self.rows.take().release(loop)
                break
        self.base.value.fill(self.c.at())
        return stepends


def all(mut loop: Loop, n: Int32, stop: Int32) -> Task[Int32]:
    var frame = All()
    frame.n.fill(n)
    frame.stop.fill(stop)
    var at = makeframe(frame^, 4)
    runframe[All](at, loop)
    return Task[Int32](at)


struct Item(Movable):
    var releases: Pointer[Int, MutUntrackedOrigin]

    def __init__(out self, releases: Pointer[Int, MutUntrackedOrigin]):
        self.releases = releases

    def __deinit__(deinit self):
        self.releases[] += 1


struct Waiting(Stepped):
    var base: Base[Item]
    var releases: Pointer[Int, MutUntrackedOrigin]

    def __init__(out self, releases: Pointer[Int, MutUntrackedOrigin]):
        self.base = Base[Item]()
        self.releases = releases

    def step(mut self) raises Failure -> Step:
        if self.base.head.closing:
            raise closed()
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
            raise closed()
        if self.base.head.state == 0:
            self.i.fill(0)
        self.i.at() += 1
        if self.i.at() == 4:
            return stepends
        self.base.value.fill(self.i.at() * 10)
        self.base.head.state = 1
        return stepitem


def stepframes(at: Address, mut loop: Loop):
    var number = placeat[UInt32](at)
    if number == 1:
        runframe[Answer[NoneType]](at, loop)
    elif number == 2:
        runframe[Pause](at, loop)
    elif number == 3:
        runframe[Names](at, loop)
    else:
        runframe[All](at, loop)


def closeframes(at: Address, mut loop: Loop) raises Failure:
    var number = placeat[UInt32](at)
    if number == 1:
        closeframe[Answer[NoneType]](at, loop)
    elif number == 2:
        closeframe[Pause](at, loop)
    elif number == 3:
        closeframe[Names](at, loop)
    else:
        closeframe[All](at, loop)


def main() raises:
    var loop = Loop(stepframes, closeframes)
    try:
        # Deliver the timer but close the enclosing task before its ready frame can run.
        var queued = pause(loop, "queued")
        var delivered: Bool
        try:
            delivered = loop.turn()
        except failure:
            queued^.release(loop)
            raise failure^
        queued^.release(loop)
        if not delivered or loop.turn():
            raise Failure("a cancelled frame remained ready", "queued")
        print(finish(pause(loop, "a"), loop, "main:1:1"))
        print(finish(all(loop, 3, 9), loop, "main:1:1"))
        print(finish(all(loop, 3, 2), loop, "main:1:1"))
        pause(loop, "b").release(loop)
        all(loop, 3, 1).release(loop)
        names(loop, 3).release(loop)
        var at = makeframe(Count(), 0)
        while True:
            var found = nextitem[Count](at)
            if found is None:
                break
            print(takeitem[Int](found.unsafe_value()))
        var other = makeframe(Count(), 0)
        _ = nextitem[Count](other)
        print(takeitem[Int](other))
        endsequence[Count](other)
        var releases = 0
        var pending = makeframe(Waiting(Pointer(to=releases).unsafe_origin_cast[MutUntrackedOrigin]()), 0)
        if nextitem[Waiting](pending) is None or releases != 0:
            raise Failure("the item was not waiting", "untaken")
        endsequence[Waiting](pending)
        if releases != 1:
            raise Failure("the untaken item must end once", "untaken")
        endprogram(loop^)
    except failure:
        endprogram(loop^, failure^)
