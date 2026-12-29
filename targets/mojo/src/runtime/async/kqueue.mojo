# Darwin uses independent read and write filters. The inbox owns the queue and its user event.

from std.ffi import external_call, get_errno
from std.os import abort
from .inbox import Token
from .poller import Waiting, Watch

comptime reading = Int16(-1)
comptime writing = Int16(-2)
comptime user = Int16(-10)
comptime add = UInt16(0x01)
comptime delete = UInt16(0x02)
comptime once = UInt16(0x10)
comptime clear = UInt16(0x20)
comptime trigger = UInt32(0x01000000)


struct Event(ImplicitlyCopyable, Movable):
    var ident: Int
    var filter: Int16
    var flags: UInt16
    var fflags: UInt32
    var data: Int
    var udata: Int

    def __init__(out self, ident: Int, filter: Int16, flags: UInt16, fflags: UInt32 = 0, data: Int = 0):
        self.ident = ident
        self.filter = filter
        self.flags = flags
        self.fflags = fflags
        self.data = data
        self.udata = 0


def queue() -> Int32:
    """A close-on-exec queue. Its caller closes it."""
    var fd = external_call["kqueue", Int32]()
    if fd >= 0 and external_call["fcntl", Int32, num_fixed_args=2](fd, Int32(2), Int32(1)) < 0:
        _ = external_call["close", Int32](fd)
        return -1
    return fd


def change(fd: Int32, var event: Event) -> Int32:
    """Submit one event change, with no events to wait for. Return zero or errno."""
    var unused = Event(0, 0, 0)
    var result = external_call["kevent", Int32](fd, Pointer(to=event), Int32(1), Pointer(to=unused), Int32(0), Int(0))
    return 0 if result == 0 else Int32(get_errno().value)


def events(fd: Int32, output: Pointer[Event, _], count: Int32, timeout: Optional[Int]) -> Int32:
    var address = timeout.value() if timeout else 0
    var unused = Event(0, 0, 0)
    return external_call["kevent", Int32](fd, Pointer(to=unused), Int32(0), output, count, address)


struct Kqueue(Waiting):
    var descriptor: Int32
    var answers: Array[Event, 64]

    @staticmethod
    def openbell() -> Int32:
        var fd = queue()
        if fd < 0 or change(fd, Event(0, user, add | clear)) != 0:
            abort("Cannot open the loop's kqueue")
        return fd

    @staticmethod
    def ring(bell: Int32):
        if change(bell, Event(0, user, 0, trigger)) != 0:
            abort("Cannot wake the loop")

    @staticmethod
    def drain(bell: Int32):
        # EV_CLEAR resets the wake on delivery.
        pass

    def __init__(out self, bell: Int32):
        self.descriptor = bell
        self.answers = Array[Event, 64](fill=Event(0, 0, 0))

    def arm(self, descriptor: Int32, send: Bool, mut watch: Watch) -> Int32:
        return change(self.descriptor, Event(Int(descriptor), writing if send else reading, add | once))

    def cancel(self, descriptor: Int32, send: Bool, mut watch: Watch) -> Bool:
        _ = change(self.descriptor, Event(Int(descriptor), writing if send else reading, delete))
        return True  # kqueue registers each direction independently.

    def remove(self, descriptor: Int32, mut watch: Watch):
        if watch.reader:
            _ = self.cancel(descriptor, False, watch)
        if watch.writer:
            _ = self.cancel(descriptor, True, watch)

    @always_inline
    def poll(mut self, timeout: Optional[Int]) -> Int32:
        # The kernel may fill at most the 64 supplied event slots.
        return events(self.descriptor, self.answers.unsafe_ptr(), 64, timeout)

    def deliver(self, count: Int32, mut watches: List[Watch], mut ready: List[Token], mut failed: List[Token]) -> Bool:
        var rang = False
        for position in range(Int(count)):
            ref event = self.answers[position]
            if event.filter == user:
                rang = True
            else:
                watches[event.ident].answer(event.filter == reading, event.filter == writing, ready)
        return rang
