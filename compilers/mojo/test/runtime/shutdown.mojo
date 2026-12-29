# End of entry, including work that a callback starts while it ends.
from std.sys import exit
from tsonic_runtime.block import Address, addressof
from tsonic_runtime.events import Ending, Uncaught, onending, onuncaught, ending
from tsonic_runtime.fault import Failure
from tsonic_runtime.frame import (
    Base, Step, Suspended, background, closeframe, makeframe, runframe, stepends, stepwaits,
)
from tsonic_runtime.inbox import Letter, Token
from tsonic_runtime.loop import Handler, Loop, waitssender


def check(ok: Bool, what: String):
    if not ok:
        print("wrong:", what)
        exit(1)


def generations() raises Failure:
    var loop = Loop()
    try:
        var first = loop.begin(waitssender)
        loop.places[Int(first.slot)].turn = 0xfffffffe
        var old = Token(first.slot, 0xfffffffe)
        loop.leave(old)
        var last = loop.begin(waitssender)
        check(last.slot == old.slot and last.turn == 0xffffffff, "last turn on the same slot")
        loop.deliver(Letter(old))
        check(loop.waiting == 1 and not loop.places[Int(last.slot)].arrived, "old answer")
        loop.deliver(Letter(last))
        loop.deliver(Letter(last))
        check(loop.waiting == 0 and loop.places[Int(last.slot)].arrived, "new answer once")
        loop.leave(last)
        check(not loop.valid(last), "the exhausted token is dead")
        var fresh = loop.begin(waitssender)
        check(fresh.slot != last.slot, "exhausted slot retired")
        loop.deliver(Letter(first))
        loop.deliver(Letter(last))
        check(loop.waiting == 1 and not loop.places[Int(fresh.slot)].arrived, "no wrap to zero")
        loop.leave(fresh)
    finally:
        loop^.end()


comptime Trace = Pointer[List[Int], MutUntrackedOrigin]


@fieldwise_init
struct Job(Suspended):
    var base: Base[Int]
    var trace: Trace
    var number: Int

    def step(mut self, mut loop: Loop) raises Failure -> Step:
        if self.base.head.closing:
            self.trace[].append(-self.number)
            return stepends
        if self.base.head.state == 0:
            self.base.head.state = 1
            loop.queue(addressof(self))
            return stepwaits
        self.trace[].append(self.number)
        self.base.value.fill(self.number)
        return stepends

    def drop(mut self, mut loop: Loop) raises Failure:
        self.trace[].append(100 + self.base.value.take())
        if self.number == 7:
            raise Failure("result", "job")


def step(at: Address, mut loop: Loop):
    runframe[Job](at, loop)


def close(at: Address, mut loop: Loop) raises Failure:
    closeframe[Job](at, loop)


def start(mut loop: Loop, trace: Trace, number: Int):
    var at = makeframe(Job(Base[Int](), trace, number), 1)
    runframe[Job](at, loop)
    background(at, loop)


@fieldwise_init
struct Idle(Handler, not Deinitable):
    var trace: Trace
    var number: Int

    def call(mut self, mut loop: Loop) raises Failure -> Optional[UInt64]:
        raise Failure("idle handler ran", "shutdown")

    def end(deinit self, mut loop: Loop) raises Failure:
        self.trace[].append(10 * self.number)
        if self.number == 4:
            _ = loop.register(Idle(self.trace, 5))
        start(loop, self.trace, self.number)
        if self.number == 8:
            raise Failure("handler", "idle")


@fieldwise_init
struct Hooks(Ending, not Deinitable):
    var trace: Trace

    def call(self, mut loop: Loop, before: Bool, code: Int32) raises Failure:
        var number = 2 if before else 3
        self.trace[].append(10 * number)
        start(loop, self.trace, number)

    def end(deinit self, mut loop: Loop) raises Failure:
        self.trace[].append(60)
        start(loop, self.trace, 6)


@fieldwise_init
struct Listener(Uncaught, not Deinitable):
    var trace: Trace

    def call(self, mut loop: Loop, failure: Failure, task: Bool) raises Failure -> Bool:
        self.trace[].append(8 if task else 9)
        return True

    def end(deinit self, mut loop: Loop) raises Failure:
        self.trace[].append(80)


def rounds(normal: Bool, listen: Bool) raises Failure:
    var trace = List[Int]()
    var at = Pointer(to=trace).unsafe_origin_cast[MutUntrackedOrigin]()
    var loop = Loop(step, close)
    onending(loop, Hooks(at))
    if listen:
        onuncaught(loop, Listener(at))
    _ = loop.register(Idle(at, 4))
    start(loop, at, 1)
    var failure: Optional[Failure] = None
    if not normal:
        failure = Failure("entry", "test")
    failure = ending(loop, failure^)
    loop^.end()
    check(Bool(failure) == (not normal and not listen), "entry error status")
    if normal:
        check(trace == [1, 101, 20, 2, 102, 30, 3, 103, 40, 4, 104, 50, 5, 105, 80, 60, 6, 106], String(trace))
    elif listen:
        check(trace == [9, 1, 101, 20, 2, 102, 30, 3, 103, 40, 4, 104, 50, 5, 105, 80, 60, 6, 106], String(trace))
    else:
        check(trace == [-1, 30, -3, 40, -4, 50, -5, 60, -6], String(trace))


def failedend(accept: Bool) raises Failure:
    var trace = List[Int]()
    var at = Pointer(to=trace).unsafe_origin_cast[MutUntrackedOrigin]()
    var loop = Loop(step, close)
    if accept:
        onuncaught(loop, Listener(at))
    start(loop, at, 7)
    start(loop, at, 1)
    var error = String()
    try:
        loop^.end()
    except failure:
        error = failure.text
    if accept:
        check(trace == [7, 107, 8, 1, 101, 80] and error == "", "offer failed result end once")
    else:
        check(trace == [7, 107, -1] and error == "result", "close after an unaccepted result end")


def handlerend(accept: Bool) raises Failure:
    var trace = List[Int]()
    var at = Pointer(to=trace).unsafe_origin_cast[MutUntrackedOrigin]()
    var loop = Loop(step, close)
    if accept:
        onuncaught(loop, Listener(at))
    _ = loop.register(Idle(at, 8))
    var message = String()
    try:
        loop^.end()
    except failure:
        message = failure.text
    if accept:
        check(trace == [80, 9, 8, 108, 80] and message == "", "accepted handler end")
    else:
        check(trace == [80, -8] and message == "handler", "rejected handler end")


def main() raises:
    try:
        generations()
        rounds(True, True)
        rounds(False, True)
        rounds(False, False)
        failedend(True)
        failedend(False)
        handlerend(True)
        handlerend(False)
    except failure:
        raise Error(failure.text)
    print("wait retirement and shutdown")
