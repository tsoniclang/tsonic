# Linux x64. Sleep on a changed turn only after a short spin.
from std.ffi import external_call
from std.atomic import Atomic
from .mutex import Lock, cell
from .place import lendstate

# futex(2) on Linux x64: the call, and what it is for.
comptime futexcall = 202
comptime futexwait: Int32 = 128
comptime futexwake: Int32 = 129
comptime attempts = 64


struct Futex(Lock):
    # The thread that has the lock, or 0.
    var owner: Atomic[UInt64]
    # Changes with each `leave` for which somebody waits.
    var turn: Atomic[Int32]
    var waiting: Atomic[Int32]

    def __init__(out self):
        self.owner = Atomic[UInt64](0)
        self.turn = Atomic[Int32](0)
        self.waiting = Atomic[Int32](0)

    def held(self, thread: UInt64) -> Bool:
        return cell(self.owner).load() == thread

    def enter(ref self, thread: UInt64):
        var free: UInt64 = 0
        if cell(self.owner).compare_exchange(free, thread):
            return
        self.wait(thread)

    @no_inline
    def wait(ref self, thread: UInt64):
        """Tries for a short time and then sleeps."""
        for _ in range(attempts):
            var free: UInt64 = 0
            if cell(self.owner).compare_exchange(free, thread):
                return
        _ = cell(self.waiting).fetch_add(1)
        while True:
            var turn = cell(self.turn).load()
            var free: UInt64 = 0
            if cell(self.owner).compare_exchange(free, thread):
                break
            _ = external_call["syscall", Int](futexcall, lendstate(self.turn), futexwait, turn, 0, 0, 0)
        _ = cell(self.waiting).fetch_sub(1)

    def leave(ref self):
        cell(self.owner).store(0)
        if cell(self.waiting).load() != 0:
            _ = cell(self.turn).fetch_add(1)
            _ = external_call["syscall", Int](futexcall, lendstate(self.turn), futexwake, Int32(1), 0, 0, 0)
