# Waits of a loop. Only the kernel registration and the representation of its answers differ.

from std.sys import CompilationTarget
from .epoll import Epoll
from .inbox import Token
from .kqueue import Kqueue
from .loop import Loop, Outside, now


@no_inline
def keep(time: Array[Int64, 2]):
    """The kernel has only the address as a number, so the value has to stay until here."""
    pass


struct Watch(ImplicitlyCopyable, Movable):
    """The two waits that a descriptor can have. `known` says that the kernel has it, unless it was closed meanwhile."""

    var reader: Optional[Token]
    var writer: Optional[Token]
    var known: Bool

    def __init__(out self):
        self.reader = None
        self.writer = None
        self.known = False

    def answer(mut self, reads: Bool, writes: Bool, mut ready: List[Token]):
        if reads and self.reader:
            ready.append(self.reader.value())
            self.reader = None
        if writes and self.writer:
            ready.append(self.writer.value())
            self.writer = None


trait Waiting(Movable, Deinitable):
    @staticmethod
    def openbell() -> Int32:
        ...

    @staticmethod
    def ring(bell: Int32):
        ...

    @staticmethod
    def drain(bell: Int32):
        ...

    def __init__(out self, bell: Int32):
        ...

    def arm(self, descriptor: Int32, writing: Bool, mut watch: Watch) -> Int32:
        ...

    def cancel(self, descriptor: Int32, writing: Bool, mut watch: Watch) -> Bool:
        ...

    def remove(self, descriptor: Int32, mut watch: Watch):
        ...

    def poll(mut self, timeout: Optional[Int]) -> Int32:
        ...

    def deliver(self, count: Int32, mut watches: List[Watch], mut ready: List[Token], mut failed: List[Token]) -> Bool:
        ...


comptime Kernel: Waiting = Epoll if CompilationTarget.is_linux() else Kqueue


def measureidle(mut loop: Loop):
    """Count time in blocking polls on this loop from the first request."""
    if not loop.outside:
        loop.outside = Outside()
    ref poller = loop.outside.value().poller
    if not poller.idle:
        poller.idle = UInt64(0)


def idletime(loop: Loop) -> UInt64:
    if loop.outside:
        ref idle = loop.outside.value().poller.idle
        if idle:
            return idle.value()
    return 0


struct Poller(Movable):
    var kernel: Kernel
    var idle: Optional[UInt64]
    # Indexed by descriptor. The system gives the smallest free number.
    var watches: List[Watch]
    var failed: List[Token]

    def __init__(out self, bell: Int32):
        self.kernel = Kernel(bell)
        self.idle = None
        self.watches = {}
        self.failed = {}

    def watch(mut self, descriptor: Int32, writing: Bool, token: Token) raises -> Bool:
        """False if the descriptor never waits, as a regular file."""
        if descriptor < 0:
            raise Error("The descriptor is not open")
        while len(self.watches) <= Int(descriptor):
            self.watches.append(Watch())
        ref watch = self.watches[Int(descriptor)]
        if watch.writer if writing else watch.reader:
            raise Error("The descriptor has a wait of this kind already")
        if writing:
            watch.writer = token
        else:
            watch.reader = token
        var error = self.kernel.arm(descriptor, writing, watch)
        if error == 0:
            return True
        self.forget(descriptor, writing)
        comptime if CompilationTarget.is_linux():
            # Both directions use one registration on epoll.
            self.watches[Int(descriptor)].answer(True, True, self.failed)
        if error == 1:  # EPERM on a descriptor that never waits
            return False
        raise Error("The descriptor is not open")

    def forget(mut self, descriptor: Int32, writing: Bool):
        ref watch = self.watches[Int(descriptor)]
        if writing:
            watch.writer = None
        else:
            watch.reader = None

    def end(mut self, descriptor: Int32, writing: Bool, token: Token):
        """A failed rearm may already have detached this token, even on a reused descriptor."""
        ref watch = self.watches[Int(descriptor)]
        var active = watch.writer if writing else watch.reader
        if not active or active.value().slot != token.slot or active.value().turn != token.turn:
            return
        self.forget(descriptor, writing)
        if not self.kernel.cancel(descriptor, writing, self.watches[Int(descriptor)]):
            self.watches[Int(descriptor)].answer(True, True, self.failed)

    def interrupt(mut self, descriptor: Int32, mut ready: List[Token]):
        """Detach both directions while the descriptor still belongs to us."""
        if descriptor < 0 or Int(descriptor) >= len(self.watches):
            return
        ref watch = self.watches[Int(descriptor)]
        if not watch.reader and not watch.writer:
            return
        self.kernel.remove(descriptor, watch)
        watch.answer(True, True, ready)

    def sleep(mut self, var limit: Optional[UInt64], mut ready: List[Token]) -> Bool:
        """Waits for an answer, at most `limit` nanoseconds. True if the bell rang."""
        if len(self.failed) > 0:
            limit = UInt64(0)
        # Seconds and nanoseconds. Without a limit the kernel gets no address.
        var time = Array[Int64, 2](fill=0)
        var address: Optional[Int] = None
        if limit:
            time[0] = Int64(limit.value() // 1_000_000_000)
            time[1] = Int64(limit.value() % 1_000_000_000)
            address = Int(Pointer(to=time))
        var count: Int32
        if self.idle and (not limit or limit.value() != 0):
            var start = now()
            count = self.kernel.poll(address)
            self.idle = self.idle.value() + (now() - start)
        else:
            count = self.kernel.poll(address)
        keep(time)
        return self.kernel.deliver(count, self.watches, ready, self.failed)
