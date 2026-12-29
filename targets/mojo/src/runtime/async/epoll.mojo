# A Linux event counter for the inbox and one registration per descriptor.

from std.ffi import external_call, get_errno
from .inbox import Token
from .poller import Waiting, Watch


comptime readmask: UInt32 = 0x001
comptime writemask: UInt32 = 0x004
comptime brokenmask: UInt32 = 0x018
comptime oncemask: UInt32 = 1 << 30
comptime controladd: Int32 = 1
comptime controlremove: Int32 = 2
comptime controlchange: Int32 = 3
comptime errormissing: Int32 = 2
comptime errorthere: Int32 = 17


struct Epoll(Waiting):
    @staticmethod
    def openbell() -> Int32:
        # EFD_CLOEXEC | EFD_NONBLOCK
        return external_call["eventfd", Int32](UInt32(0), Int32(0o2004000))

    @staticmethod
    def ring(bell: Int32):
        var one: UInt64 = 1
        _ = external_call["write", Int](bell, Pointer(to=one), UInt64(8))

    @staticmethod
    def drain(bell: Int32):
        var count: UInt64 = 0
        _ = external_call["read", Int](bell, Pointer(to=count), UInt64(8))

    var descriptor: Int32
    var bell: Int32
    # The answers of the kernel: 12 bytes each on Linux x64, first the mask, then the descriptor.
    var events: Array[UInt32, 192]

    def __init__(out self, bell: Int32):
        # EPOLL_CLOEXEC
        self.descriptor = external_call["epoll_create1", Int32](Int32(0o2000000))
        self.bell = bell
        self.events = Array[UInt32, 192](fill=0)
        _ = self.control(controladd, bell, readmask)

    def __deinit__(deinit self):
        _ = external_call["close", Int32](self.descriptor)

    def control(self, operation: Int32, descriptor: Int32, mask: UInt32) -> Int32:
        """Zero, or the number of the error."""
        var event = Array[UInt32, 3](fill=0)
        event[0] = mask
        event[1] = UInt32(descriptor)
        var result = external_call["epoll_ctl", Int32](self.descriptor, operation, descriptor, Pointer(to=event))
        return 0 if result == 0 else Int32(get_errno().value)

    def arm(self, descriptor: Int32, writing: Bool, mut watch: Watch) -> Int32:
        var mask = oncemask
        if watch.reader:
            mask |= readmask
        if watch.writer:
            mask |= writemask
        var error = self.control(controlchange if watch.known else controladd, descriptor, mask)
        # The number was closed and opened again, or something else has it in this set already.
        if error == errormissing:
            error = self.control(controladd, descriptor, mask)
        elif error == errorthere:
            error = self.control(controlchange, descriptor, mask)
        watch.known = error == 0
        return error

    def cancel(self, descriptor: Int32, writing: Bool, mut watch: Watch) -> Bool:
        if watch.reader or watch.writer:
            return self.arm(descriptor, not writing, watch) == 0
        self.remove(descriptor, watch)
        return True

    def remove(self, descriptor: Int32, mut watch: Watch):
        if watch.known:
            _ = self.control(controlremove, descriptor, 0)
            watch.known = False

    @always_inline
    def poll(mut self, timeout: Optional[Int]) -> Int32:
        var address = timeout.value() if timeout else 0
        return external_call["epoll_pwait2", Int32](self.descriptor, Pointer(to=self.events), Int32(64), address, Int(0))

    def deliver(self, count: Int32, mut watches: List[Watch], mut ready: List[Token], mut failed: List[Token]) -> Bool:
        var rang = False
        for position in range(Int(count)):
            var mask = self.events[position * 3]
            var descriptor = Int32(self.events[position * 3 + 1])
            if descriptor == self.bell:
                rang = True
            else:
                ref watch = watches[Int(descriptor)]
                var broken = (mask & brokenmask) != 0
                watch.answer(broken or (mask & readmask) != 0, broken or (mask & writemask) != 0, ready)
                if watch.reader or watch.writer:
                    if self.arm(descriptor, Bool(watch.writer), watch) != 0:
                        watch.answer(True, True, failed)
        return rang
