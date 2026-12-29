# Each invocation runs in its own process. The parent compares the complete trace and status.
from std.sys import argv

from tsonic_runtime.events import Ending, Uncaught, exitnow, onending, onuncaught, unhandled
from tsonic_runtime.fault import Failure
from tsonic_runtime.block import Address, addressof
from tsonic_runtime.frame import (
    Base, Step, Suspended, Task, background, closeframe, finish, makeframe, runframe, stepends, stepwaits,
)
from tsonic_runtime.loop import Handler, Loop, endprogram


@fieldwise_init
struct Last(Ending, not Deinitable):
    var mode: String

    def call(self, mut loop: Loop, before: Bool, code: Int32) raises Failure:
        if before:
            print("before", code)
            if self.mode == "before-error":
                raise Failure("before", "B")
            if self.mode == "direct-before":
                exitnow(loop, 12)
            if self.mode == "status":
                loop.status = Int32(4)
            if self.mode == "normal":
                _ = loop.call(0, Alarm(False))
        else:
            print("exit", code)
            if self.mode == "exit-error" or self.mode == "release" or self.mode == "direct-error":
                raise Failure("exit", "E")
            if self.mode == "status":
                loop.status = Int32(7)
            if self.mode == "clear":
                loop.status = None
            if self.mode == "inside":
                exitnow(loop, 6)

    def end(deinit self, mut loop: Loop) raises Failure:
        print("end")
        if self.mode == "release":
            raise Failure("release", "R")


@fieldwise_init
struct Errors(Uncaught, not Deinitable):
    var mode: String

    def call(self, mut loop: Loop, failure: Failure, task: Bool) raises Failure -> Bool:
        print("task" if task else "error", failure.text)
        if self.mode == "listener":
            raise Failure("listener", "L")
        return self.mode != "declined" and (self.mode != "twice" or failure.text != "later")

    def end(deinit self, mut loop: Loop) raises Failure:
        print("drop")
        if self.mode == "release":
            raise Failure("first release", "F")


@fieldwise_init
struct Alarm(Handler, not Deinitable):
    var fails: Bool

    def call(mut self, mut loop: Loop) raises Failure -> Optional[UInt64]:
        print("alarm")
        if self.fails:
            raise Failure("alarm", "A")
        return None

    def end(deinit self, mut loop: Loop) raises Failure:
        print("cancel")


@fieldwise_init
struct Work(Suspended):
    var base: Base[Int]
    var name: String

    def step(mut self, mut loop: Loop) raises Failure -> Step:
        if self.base.head.closing:
            print("close", self.name)
            if self.name == "twice":
                raise Failure("closed", "C")
            return stepends
        if self.base.head.state == 0:
            self.base.head.state = 1
            loop.queue(addressof(self))
            return stepwaits
        print("finish", self.name)
        if self.name == "fail":
            raise Failure("later", "T")
        self.base.value.fill(1)
        return stepends


def step(at: Address, mut loop: Loop):
    runframe[Work](at, loop)


def close(at: Address, mut loop: Loop) raises Failure:
    closeframe[Work](at, loop)


def start(mut loop: Loop, name: String) -> Task[Int]:
    var at = makeframe(Work(Base[Int](), name), 1)
    runframe[Work](at, loop)
    return Task[Int](at)


def jobs(mut loop: Loop, mode: String) raises Failure:
    if mode == "accept-task" or mode == "accept-main" or mode == "twice":
        onuncaught(loop, Errors(mode))
    if mode != "accept-main" and mode != "reject-main":
        background(start(loop, "fail").leave(), loop)
    background(start(loop, "save").leave(), loop)
    if mode == "accept-main" or mode == "reject-main":
        raise Failure("main", "M")
    if mode == "twice":
        _ = finish(start(loop, "twice"), loop, "main")
    if mode == "waiting":
        _ = finish(start(loop, "main"), loop, "main")


def program(mut loop: Loop, mode: String) raises Failure:
    if (mode == "accept-task" or mode == "accept-main" or mode == "reject-task"
        or mode == "reject-main" or mode == "waiting" or mode == "twice"):
        jobs(loop, mode)
        return
    if mode == "only-errors":
        onuncaught(loop, Errors(mode))
        raise Failure("alone", "O")
    if mode != "plain":
        onending(loop, Last(mode))
    if mode == "unhandled" or mode == "plain":
        raise Failure("main", "M")
    if mode == "direct" or mode == "direct-error" or mode == "clear":
        exitnow(loop, 5)
    if mode == "status":
        loop.status = Int32(2)
    if mode == "normal" or mode == "before-error" or mode == "status":
        return
    onuncaught(loop, Errors(mode))
    if mode == "task":
        unhandled(loop, Failure("rejected", "T"))
        print("continued")
    elif mode == "handled" or mode == "release" or mode == "exit-error":
        raise Failure("main", "M")
    elif mode == "handler" or mode == "declined" or mode == "listener":
        _ = loop.call(0, Alarm(True))
        _ = loop.call(0, Alarm(False))
        _ = loop.turn()
        _ = loop.turn()
        print("continued")


def main() raises:
    var loop = Loop(step, close)
    var mode = argv()[1]
    if mode == "two-endings":
        onending(loop, Last(mode))
        onending(loop, Last(mode))
    if mode == "two-handlers":
        onuncaught(loop, Errors(mode))
        onuncaught(loop, Errors(mode))
    if mode == "worker":
        # A worker owns a separate loop. Only the launcher can deliver process events.
        var worker = Loop()
        worker.status = Int32(8)
        onending(loop, Last(mode))
        try:
            worker^.end()
        except failure:
            return endprogram(loop^, failure^)
        print("worker")
        return endprogram(loop^)
    if mode == "detached":
        loop.status = Int32(8)
        try:
            loop^.end()
        except failure:
            raise Error(failure.text)
        print("detached")
        return
    if mode == "immediate":
        exitnow(loop, 3)
    try:
        program(loop, mode)
        endprogram(loop^)
    except failure:
        endprogram(loop^, failure^)
