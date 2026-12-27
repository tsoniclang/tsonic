# The lock of the language: a value that one thread at a time can use. A second attempt of the thread that has it is a failure.

from std.atomic import Atomic
from std.ffi import external_call
from std.sys import CompilationTarget

from .fault import Failure, reentry
from .place import Change, Planned, Read, lendstate

from .futex import Futex
from .unfair import Unfair


trait Lock(Movable, Deinitable):
    def __init__(out self):
        ...

    def held(self, thread: UInt64) -> Bool:
        ...

    def enter(self, thread: UInt64):
        ...

    def leave(self):
        ...


comptime Gate: Lock = Futex if CompilationTarget.is_linux() else Unfair


@always_inline
def cell[T: Movable & Deinitable](ref place: T) -> ref[Change] Atomic[T]:
    """Several threads change these fields, so they are reached only through their address."""
    # The lock protocol restricts interior changes to atomic operations.
    return lendstate(place).unsafe_bitcast[Atomic[T]]()[]


struct Mutex[T: AnyType](Movable where conforms_to(T, Movable), Deinitable where conforms_to(T, Deinitable)):
    var gate: Gate
    var value: Self.T

    def __init__(out self, var value: Self.T) where conforms_to(Self.T, Movable):
        self.gate = Gate()
        self.value = value^

    def take(deinit self) -> Self.T where conforms_to(Self.T, Movable):
        """The end of the lock. What it protects is released by its own rules."""
        return self.value^


struct Guard[T: Movable, r: ImmOrigin](Planned, not Deinitable else "a defect of the compiler: a guard that is not released"):
    comptime Error = Never
    var mutex: Pointer[Mutex[Self.T], Self.r]

    def __init__(out self, mutex: Pointer[Mutex[Self.T], Self.r]):
        self.mutex = mutex

    @always_inline
    def at(self) -> ref[Change] Self.T:
        """What the lock protects."""
        return lendstate(self.mutex[].value)[]

    def release(deinit self):
        self.mutex[].gate.leave()


def lockmutex[T: Movable](ref mutex: Mutex[T], place: StaticString) raises Failure -> Guard[T, Read]:
    """Waits until the lock is free. If this thread has it already, that is the failure `reentry`."""
    var thread = external_call["pthread_self", UInt64]()
    if mutex.gate.held(thread):
        raise reentry(place)
    mutex.gate.enter(thread)
    # The guard cannot outlive the locked mutex.
    return Guard[T, Read](Pointer(to=mutex).unsafe_mut_cast[False]().unsafe_origin_cast[Read]())
