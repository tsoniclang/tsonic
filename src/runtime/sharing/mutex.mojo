# The lock of the language: a value that one thread at a time can use. A second attempt of the thread that has it is a failure.

from std.atomic import Atomic
from std.ffi import _Global, external_call
from std.sys import CompilationTarget

from .fault import Failure, reentry
from .inbox import Condition, Lock as SleepingLock
from .place import Change, Planned, Read, lendstate

from .futex import Futex
from .unfair import Unfair


trait Lock(Movable, Deinitable):
    def __init__(out self):
        ...

    def held(self, thread: UInt64) -> Bool:
        ...

    def enter(ref self, thread: UInt64):
        ...

    def leave(ref self):
        ...


struct LocalGate(Lock):
    var busy: Bool

    def __init__(out self):
        self.busy = False

    def held(self, thread: UInt64) -> Bool:
        return self.busy

    def enter(ref self, thread: UInt64):
        # A local gate is reachable only on this thread, which has just tested reentry.
        Pointer(to=self.busy).unsafe_mut_cast[True]()[] = True

    def leave(ref self):
        # Only the live guard calls leave.
        Pointer(to=self.busy).unsafe_mut_cast[True]()[] = False


comptime Gate: Lock = Futex if CompilationTarget.is_linux() else Unfair
comptime GateFor[exposed: Bool] = Gate if exposed else LocalGate


@always_inline
def cell[T: Movable & Deinitable](ref place: Atomic[T]) -> ref[Change] Atomic[T]:
    """Several threads change these fields, so they are reached only through their address."""
    # The lock protocol restricts interior changes to atomic operations.
    return lendstate(place)[]


struct Mutex[T: AnyType, exposed: Bool](Movable where conforms_to(T, Movable), Deinitable where conforms_to(T, Deinitable)):
    var gate: GateFor[Self.exposed]
    var identity: Atomic[UInt64]
    var value: Self.T

    def __init__(out self, var value: Self.T) where conforms_to(Self.T, Movable):
        self.gate = GateFor[Self.exposed]()
        self.identity = Atomic[UInt64](0)
        self.value = value^

    def take(deinit self) -> Self.T where conforms_to(Self.T, Movable):
        """The end of the lock. What it protects is released by its own rules."""
        return self.value^


struct Guard[T: Movable, r: ImmOrigin, exposed: Bool](Planned, not Deinitable else "a defect of the compiler: a guard that is not released"):
    comptime Error = Never
    var mutex: Pointer[Mutex[Self.T, Self.exposed], Self.r]

    def __init__(out self, mutex: Pointer[Mutex[Self.T, Self.exposed], Self.r]):
        self.mutex = mutex

    @always_inline
    def at(self) -> ref[Change] Self.T:
        """What the lock protects."""
        # This guard has exclusive access until its release.
        return Pointer(to=self.mutex[].value).unsafe_mut_cast[True]()[]

    def release(deinit self):
        self.mutex[].gate.leave()


@always_inline
def _caller[exposed: Bool]() -> UInt64:
    comptime if exposed:
        return external_call["pthread_self", UInt64]()
    else:
        return 0


def lockmutex[T: Movable, exposed: Bool](ref mutex: Mutex[T, exposed], place: StaticString) raises Failure -> Guard[T, Read, exposed]:
    """Waits until the lock is free. If this thread has it already, that is the failure `reentry`."""
    var thread = _caller[exposed]()
    if mutex.gate.held(thread):
        raise reentry(place)
    mutex.gate.enter(thread)
    # The guard cannot outlive the locked mutex.
    return Guard[T, Read, exposed](Pointer(to=mutex).unsafe_mut_cast[False]().unsafe_origin_cast[Read]())


def _counter() -> Atomic[UInt64]:
    return Atomic[UInt64](0)


comptime _Identities = _Global["tsonic_runtime.mutex.identities", _counter]


def _bind_identity(ref number: Atomic[UInt64]) raises Failure -> UInt64:
    var installed = cell(number).load()
    if installed != 0:
        return installed
    # The global owns the counter. All use of its pointee is atomic.
    try:
        var counter = _Identities.get_or_create_ptr()
        var last = counter[].load()
        while last != ~UInt64(0):
            var fresh = last + 1
            if counter[].compare_exchange(last, fresh):
                # A concurrent factory can win. Use the installed number then.
                if cell(number).compare_exchange(installed, fresh):
                    return fresh
                return installed
    except error:
        raise Failure(String(error), "")
    installed = cell(number).load()
    if installed != 0:
        return installed
    raise Failure("No mutex identities left", "")


struct WaitSet(Movable):
    # No address of the mutex or its value survives the factory call.
    var _identity: UInt64
    var _lock: SleepingLock
    var _changed: Condition

    def __init__(out self, ref number: Atomic[UInt64]) raises Failure:
        self._identity = _bind_identity(number)
        self._lock = SleepingLock()
        self._changed = Condition()

    def wait[T: Movable, r: ImmOrigin, exposed: Bool](
        self, mut locked: Guard[T, r, exposed]
    ) raises Failure:
        if cell(locked.mutex[].identity).load() != self._identity:
            raise Failure("The guard belongs to another mutex", "")
        var thread = _caller[exposed]()
        # A notifier cannot pass this lock between release and registration.
        self._lock.enter()
        locked.mutex[].gate.leave()
        var status = self._changed.wait(self._lock)
        self._lock.leave()
        locked.mutex[].gate.enter(thread)
        if status != 0:
            raise Failure("Cannot wait on the condition", "")

    def signal(self):
        self._lock.enter()
        self._changed.one()
        self._lock.leave()

    def signal_all(self):
        self._lock.enter()
        self._changed.all()
        self._lock.leave()


def waitset[T: AnyType, exposed: Bool](ref mutex: Mutex[T, exposed]) raises Failure -> WaitSet:
    return WaitSet(mutex.identity)
