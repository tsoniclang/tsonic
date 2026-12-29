# Stable system synchronization primitives.


from std.ffi import external_call
from std.memory.alloc import unsafe_alloc
from std.os import abort
from std.sys import CompilationTarget

comptime MutexBytes = Array[UInt64, 5 if CompilationTarget.is_linux() else 8]


comptime Raw = Pointer[NoneType, MutUntrackedOrigin]
comptime Drop = def(Raw) thin -> None


struct Lock(Movable):
    """The mutex of the operating system. Other threads write these bytes
    while this one waits. So they have a block of their own, and only its address is here: a loan of them for change would
    tell the compiler that nobody else touches them."""

    var at: Pointer[MutexBytes, MutUntrackedOrigin]

    def __init__(out self):
        # The native mutex needs a stable address until destruction.
        self.at = unsafe_alloc[MutexBytes](1)
        self.at.unsafe_write(MutexBytes(fill=0))
        comptime if not CompilationTarget.is_linux():
            if external_call["pthread_mutex_init", Int32](self.at, Int(0)) != 0:
                abort("Cannot initialize a lock for the loop")

    def __deinit__(deinit self):
        _ = external_call["pthread_mutex_destroy", Int32](self.at)
        # The mutex is destroyed before its backing storage is freed.
        self.at.unsafe_free()

    @always_inline
    def enter(self):
        _ = external_call["pthread_mutex_lock", Int32](self.at)

    @always_inline
    def leave(self):
        _ = external_call["pthread_mutex_unlock", Int32](self.at)


struct Condition(Movable):
    """The condition of the operating system: 48 bytes on both systems. The bytes are in a block like those of a lock."""

    var at: Pointer[Array[UInt64, 6], MutUntrackedOrigin]

    def __init__(out self):
        # The condition variable cannot move while threads wait.
        self.at = unsafe_alloc[Array[UInt64, 6]](1)
        self.at.unsafe_write(Array[UInt64, 6](fill=0))
        comptime if not CompilationTarget.is_linux():
            if external_call["pthread_cond_init", Int32](self.at, Int(0)) != 0:
                abort("Cannot initialize a condition for the loop")

    def __deinit__(deinit self):
        _ = external_call["pthread_cond_destroy", Int32](self.at)
        # No waiter remains when the condition storage is freed.
        self.at.unsafe_free()

    def wait(self, lock: Lock) -> Int32:
        """Opens the lock while it sleeps. What the lock protects has to be read again afterwards."""
        return external_call["pthread_cond_wait", Int32](self.at, lock.at)

    def one(self):
        _ = external_call["pthread_cond_signal", Int32](self.at)

    def all(self):
        _ = external_call["pthread_cond_broadcast", Int32](self.at)
