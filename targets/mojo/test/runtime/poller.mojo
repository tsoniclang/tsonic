# The wait for writing can end while the same descriptor is still waiting for a byte.
from std.ffi import external_call
from std.sys import CompilationTarget
from tsonic_runtime.kqueue import Event, queue, change, events

from tsonic_runtime.fault import Failure
from tsonic_runtime.loop import Handler, Loop, endprogram
from tsonic_runtime.poller import measureidle, idletime
from tsonic_runtime.task import Pending


def wait(mut loop: Loop, fd: Int32, writing: Bool) -> Pending[NoneType]:
    try:
        return loop.writable(fd) if writing else loop.readable(fd)
    except error:
        print("cannot start wait", error)
        return Pending[NoneType](NoneType())


def concurrent(mut loop: Loop, cancel: Bool) raises Failure:
    var pair = Array[Int32, 2](fill=0)
    if external_call["socketpair", Int32](Int32(1), Int32(1), Int32(0), Pointer(to=pair)) != 0:
        raise Failure("socketpair", "start")
    var reader = wait(loop, pair[0], False)
    var writer = wait(loop, pair[0], True)
    try:
        if cancel:
            writer^.close(loop)
        else:
            _ = loop.finish(writer^, "write")
    except failure:
        reader^.close(loop)
        raise failure^
    if reader.ready(loop) or loop.waiting != 1:
        reader^.close(loop)
        raise Failure("read wait ended early", "read")
    var byte: UInt8 = 7
    _ = external_call["write", Int](pair[1], Pointer(to=byte), UInt64(1))
    _ = loop.finish(reader^, "read")
    _ = external_call["close", Int32](pair[1])
    _ = external_call["close", Int32](pair[0])
    if loop.waiting != 0:
        raise Failure("wait remains", "end")


def rearm(mut loop: Loop, cancel: Bool) raises Failure:
    # epoll couples the two directions. Close the fd before cancelling the writer so its MOD fails.
    var pair = Array[Int32, 2](fill=0)
    if external_call["socketpair", Int32](Int32(1), Int32(1), Int32(0), Pointer(to=pair)) != 0:
        raise Failure("socketpair", "rearm")
    var reader = wait(loop, pair[0], False)
    var writer = wait(loop, pair[0], True)
    var old = pair[0]
    _ = external_call["close", Int32](pair[0])
    _ = external_call["close", Int32](pair[1])
    writer^.close(loop)
    if not cancel:
        try:
            _ = loop.finish(reader^, "reader")
        except failure:
            if failure.place == "reader" and failure.text == "The descriptor is not open" and loop.waiting == 0:
                return
            raise failure^
        raise Failure("rearm succeeded after close", "rearm")
    # The detached failure must neither clear the replacement's registration nor satisfy it.
    if external_call["pipe", Int32](Pointer(to=pair)) != 0 or pair[0] != old:
        reader^.close(loop)
        raise Failure("descriptor not reused", "rearm")
    var fresh = wait(loop, old, False)
    reader^.close(loop)
    var byte: UInt8 = 1
    _ = external_call["write", Int](pair[1], Pointer(to=byte), UInt64(1))
    try:
        _ = loop.finish(fresh^, "fresh")
    finally:
        _ = external_call["close", Int32](pair[0])
        _ = external_call["close", Int32](pair[1])
    if loop.waiting != 0:
        raise Failure("a replacement wait was left", "rearm")


def private_queue(mut loop: Loop) raises Failure:
    var fd = queue()
    if fd < 0:
        raise Failure("kqueue", "start")
    try:
        if change(fd, Event(5, -10, 0x21)) != 0:
            raise Failure("EVFILT_USER", "register")
        var pending = wait(loop, fd, False)
        if change(fd, Event(5, -10, 0, 0x01000000)) != 0:
            pending^.close(loop)
            raise Failure("NOTE_TRIGGER", "trigger")
        _ = loop.finish(pending^, "private")
        var event = Event(0, 0, 0)
        if events(fd, Pointer(to=event), 1, None) != 1 or event.ident != 5:
            raise Failure("wrong event", "private")
    finally:
        _ = external_call["close", Int32](fd)


def measured(mut loop: Loop) raises Failure:
    if idletime(loop) != 0 or loop.outside:
        raise Failure("reading idle time started the poller", "first")
    var off = loop.sleep(2_000_000)
    _ = loop.finish(off^, "off")
    if idletime(loop) != 0:
        raise Failure("counted before the first request", "off")
    measureidle(loop)
    var timer = loop.sleep(20_000_000)
    _ = loop.finish(timer^, "timer")
    var before = idletime(loop)
    if before < 15_000_000:
        raise Failure("timer wait omitted", "timer")
    measureidle(loop)
    for _ in range(2000):
        var active = loop.sleep(0)
        _ = loop.finish(active^, "active")
    if idletime(loop) != before:
        raise Failure("count reset or nonblocking work counted", "active")


@fieldwise_init
struct Receipt(Handler, not Deinitable):
    var trace: Pointer[List[Int], MutUntrackedOrigin]
    var value: Int

    def call(mut self, mut loop: Loop) raises Failure -> Optional[UInt64]:
        self.trace[].append(self.value)
        return UInt64(1)

    def end(deinit self, mut loop: Loop) raises Failure:
        self.trace[].append(-self.value)


def receipts() raises:
    var trace = List[Int]()
    var at = Pointer(to=trace).unsafe_origin_cast[MutUntrackedOrigin]()
    var pair = Array[Int32, 2](fill=-1)
    if external_call["pipe", Int32](pair.unsafe_ptr()) != 0:
        raise Error("pipe")
    var loop = Loop()
    try:
        loop.when_readable(pair[0], Receipt(at, 1))
        try:
            loop.when_readable(pair[0], Receipt(at, 2))
            raise Error("duplicate watch accepted")
        except error:
            if String(error) != "The descriptor has a wait of this kind already" or trace != [-2] or loop.waiting != 1:
                raise Error("duplicate watch did not end its handler")
        loop.interrupt(pair[0])
        try:
            _ = loop.turn()
        except failure:
            raise Error(failure.text)
        if trace != [-2, 1, -1] or loop.waiting:
            raise Error("interrupted handler repeated")
        loop.when_readable(pair[0], Receipt(at, 3))
        _ = external_call["close", Int32](pair[1])
        pair[1] = -1
        try:
            _ = loop.turn()
        except failure:
            raise Error(failure.text)
        if trace != [-2, 1, -1, 3, -3] or loop.waiting:
            raise Error("readable handler did not end at EOF")
        loop.when_readable(pair[0], Receipt(at, 4))
        if loop.backgrounds:
            raise Error("readable handler started a background task")
    finally:
        endprogram(loop^)
        _ = external_call["close", Int32](pair[0])
        if pair[1] >= 0:
            _ = external_call["close", Int32](pair[1])
    if trace != [-2, 1, -1, 3, -3, -4]:
        raise Error("pending handler ran at shutdown")


def main() raises:
    receipts()
    var loop = Loop()
    loop.interrupt(0)
    var refused = False
    try:
        measured(loop)
    except failure:
        endprogram(loop^, failure^)
        return
    try:
        loop.readable(-1).close(loop)
    except error:
        refused = String(error) == "The descriptor is not open"
    try:
        if not refused or loop.waiting != 0:
            raise Failure("invalid descriptor kept a wait", "negative")
        concurrent(loop, True)
        concurrent(loop, False)
        comptime if CompilationTarget.is_linux():
            rearm(loop, False)
            rearm(loop, True)
        else:
            private_queue(loop)
        var other = Loop()
        measureidle(other)
        if idletime(other) != 0:
            endprogram(other^)
            raise Failure("counter shared by two loops", "new")
        endprogram(other^)
        endprogram(loop^)
    except failure:
        endprogram(loop^, failure^)
    print("two directions and an invalid descriptor")
