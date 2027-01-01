# The operating system owns synchronization of the bytes. Keep each initialized address stable for every waiter.
# Use the native mutex size and alignment for the selected platform.
comptime MutexBytes = Array[UInt64, 5 if CompilationTarget.is_linux() else 8]

# Opaque stable storage paired with its concrete operation and retirement.
comptime Raw = Pointer[NoneType, MutUntrackedOrigin]

# Consume the associated allocation exactly once at its original address.
comptime Drop = def(Raw) thin -> None

# A native mutex in stable storage. Access via the lock protocol even when the enclosing handle is shared.
struct Lock(Movable):
    var at: Pointer[MutexBytes, MutUntrackedOrigin]

    def __init__(out self):
        """Allocate and initialize the native mutex before exposing its handle."""
        ...

    def __deinit__(deinit self):
        """Destroy the idle mutex and free its storage after the last user."""
        ...

    def enter(self):
        """Acquire exclusive access before observing the protected state."""
        ...

    def leave(self):
        """Release the mutex after publishing the protected changes."""
        ...

# A native condition variable retained until all waits have returned.
struct Condition(Movable):
    var at: Pointer[Array[UInt64, 6], MutUntrackedOrigin]

    def __init__(out self):
        """Allocate and initialize the native condition before its first wait."""
        ...

    def __deinit__(deinit self):
        """Destroy and release storage only after all waiters have left."""
        ...

    def wait(self, lock: Lock) -> Int32:
        """Atomically release the held mutex while waiting and reacquire before return. Return the native status and require a fresh predicate check."""
        ...

    def one(self):
        """Notify one waiter. The protected predicate determines whether it may proceed."""
        ...

    def all(self):
        """Wake all waiters so each can check the protected state again."""
        ...
