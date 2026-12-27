# Values with several owners, locks, and both on several threads. The thread checker runs it too.
from std.sys import argv, exit
from std.atomic import Atomic
from tsonic_runtime.count import addowner, addunlessgone, leaveowner
from tsonic_runtime.block import placeat
from tsonic_runtime.fault import Failure
from tsonic_runtime.loop import Loop
from tsonic_runtime.mutex import Mutex, cell, lockmutex
from tsonic_runtime.place import LocalAtomic, Planned, endvalue, lend, lendstate, takefrom
from tsonic_runtime.shared import Shared, Weak, releaseshared, sharedvalue, startshared, upgradeweak, weakof
from tsonic_runtime.task import Pending, Work


struct Checks:
    var count: Int
    var wrong: Int

    def __init__(out self):
        self.count = 0
        self.wrong = 0

    def that(mut self, holds: Bool, what: String):
        self.count += 1
        if holds:
            return
        self.wrong += 1
        print("wrong:", what)


struct Loud(Planned, not Deinitable):
    """Its end fails."""
    comptime Error = Failure
    var ends: Pointer[Int, MutUntrackedOrigin]

    def __init__(out self, mut ends: Int):
        self.ends = Pointer(to=ends).unsafe_origin_cast[MutUntrackedOrigin]()

    def release(deinit self) raises Failure:
        self.ends[] += 1
        raise Failure("loud", "here")


def fails(var owner: Shared[Loud, True]) -> Bool:
    try:
        releaseshared(owner^)
    except failure:
        return failure.text == "loud"
    return False


def owners(mut checks: Checks):
    var first = Shared[String, False]("a text that is too long to be stored in place")
    var weak = weakof(first)
    var second = first.copy()
    checks.that(sharedvalue(second)[].byte_length() == 45, "the value of a second owner")
    var third = upgradeweak(weak)
    checks.that(third is not None, "a weak owner while others live")
    endvalue(first^)
    endvalue(second^)
    checks.that(upgradeweak(weak) is not None, "one owner is left")
    endvalue(third^)
    checks.that(upgradeweak(weak) is None, "no owner is left")
    var ends = 0
    var loud = Shared[Loud, True](Loud(ends))
    var other = loud.copy()
    checks.that(not fails(loud^) and ends == 0, "the first of two owners ends nothing")
    checks.that(fails(other^) and ends == 1, "the last owner ends the value, and its error arrives")


def failingpayload(mut checks: Checks):
    var ends = 0
    var owner = Shared[Loud, False](Loud(ends))
    var weak = weakof(owner)
    checks.that(startshared(owner.copy(), 7) is None, "one strong owner remains")
    var work = startshared(owner^, 7)
    if work is None:
        checks.that(False, "missing release")
        return
    ref releases = work.unsafe_value()
    var again = upgradeweak(weak)
    checks.that(again is None, "promotion closed before payload release")
    again^.deinit_assert_empty()
    try:
        takefrom(placeat[Loud](releases.at)).release()
    except failure:
        releases.fail(failure^)
    checks.that(not releases.advance() and ends == 1, "failure still ends the payload")
    try:
        releases.finish()
        checks.that(False, "lost failure")
    except failure:
        checks.that(failure.text == "loud", "failure survives block release")


@no_inline
def aliases[exposed: Bool](
    a: Pointer[Mutex[Int32, exposed], ImmUnsafeAnyOrigin],
    b: Pointer[Mutex[Int32, exposed], ImmUnsafeAnyOrigin],
) raises Failure -> Int32:
    var first = lockmutex(a[], "first")
    first.at() += 2
    var refused = False
    try:
        var second = lockmutex(b[], "again")
        second^.release()
    except failure:
        refused = failure.text == "The lock is already held"
    first^.release()
    var after = lockmutex(b[], "after")
    var result = after.at()
    after^.release()
    return result if refused else -1


def locks[exposed: Bool](mut checks: Checks) raises Failure:
    var mutex = Mutex[Int32, exposed](4)
    var held = lockmutex(mutex, "a")
    held.at() += 1
    var text = String()
    try:
        var again = lockmutex(mutex, "b")
        again^.release()
    except failure:
        text = failure.text + " " + String(failure.place)
    held^.release()
    checks.that(text == "The lock is already held b", "a lock that its thread holds: " + text)
    var last = lockmutex(mutex, "c")
    checks.that(last.at() == 5, "the value behind the lock")
    last^.release()
    try:
        var taken = lockmutex(mutex, "before")
        try:
            raise Failure("inside", "protected")
        finally:
            taken^.release()
    except failure:
        checks.that(failure.text == "inside", "failed critical section")
    var final = lockmutex(mutex, "after")
    checks.that(final.at() == 5, "released on failure")
    final^.release()
    var seen = aliases(lend(mutex), lend(mutex))
    checks.that(seen == 7, "an alias sees the held gate and the changed payload")
    var next = lockmutex(mutex, "caller")
    checks.that(next.at() == 7, "the caller sees the release and the change")
    next^.release()


def counters[atomic: Bool](mut checks: Checks, mode: String):
    var n: UInt32 = 0x7fffffff
    var at = Pointer(to=n).unsafe_origin_cast[MutUntrackedOrigin]()
    addowner[atomic](at)
    checks.that(n == 0x80000000, "last permitted owner")
    if mode == "copy":
        addowner[atomic](at)
    if mode == "promote":
        _ = addunlessgone[atomic](at)
    checks.that(not leaveowner[atomic](at) and n == 0x7fffffff, "decrement from maximum")
    checks.that(addunlessgone[atomic](at) and n == 0x80000000, "last permitted promotion")
    n = 0
    if mode == "zero":
        addowner[atomic](at)
    checks.that(not addunlessgone[atomic](at) and n == 0, "no revival")


@no_inline
def increment(
    a: Pointer[LocalAtomic[Int32], ImmUnsafeAnyOrigin],
    b: Pointer[LocalAtomic[Int32], ImmUnsafeAnyOrigin],
) -> Int32:
    lendstate(a[])[].store(a[].load() + 1)
    return b[].load()


def cells(mut checks: Checks):
    var local = LocalAtomic[Int32](12)
    lendstate(local)[].store(13)
    checks.that(local.load() == 13, "local store")
    var seen = increment(lend(local), lend(local))
    checks.that(seen == 14 and local.load() == 14, "aliased local store")
    var exposedCell = Atomic[Int32](14)
    lendstate(exposedCell)[].store(15)
    checks.that(exposedCell.load() == 15, "exposed store")


struct State(Movable):
    var total: Mutex[List[Int], True]
    var ends: Shared[Atomic[Int64], True]

    def __init__(out self, ends: Shared[Atomic[Int64], True]):
        self.total = Mutex[List[Int], True](List[Int]())
        self.ends = ends.copy()

    def __deinit__(deinit self):
        _ = cell(sharedvalue(self.ends)[]).fetch_add(1)


# Meet at the same point with the last two owners, one on each thread.
struct Last(Work):
    comptime Result = Int
    var state: Shared[State, True]
    var ready: Shared[Atomic[Int64], True]

    def __init__(out self, var state: Shared[State, True], ready: Shared[Atomic[Int64], True]):
        self.state = state^
        self.ready = ready.copy()

    def run(deinit self) -> Int:
        _ = cell(sharedvalue(self.ready)[]).fetch_add(1)
        while cell(sharedvalue(self.ready)[]).load() != 2:
            pass
        var work = startshared(self.state^, 17)
        if work is None:
            return 0
        ref releases = work.unsafe_value()
        endvalue(takefrom(placeat[State](releases.at)))
        if releases.advance() or releases.step != 17:
            return -1
        return 1


def lastowners(mut checks: Checks, mut loop: Loop) raises Failure:
    for _ in range(1000):
        var ends = Shared[Atomic[Int64], True](Atomic[Int64](0))
        var state = Shared[State, True](State(ends))
        var weak = weakof(state)
        var ready = Shared[Atomic[Int64], True](Atomic[Int64](0))
        var pending = loop.work(Last(state.copy(), ready))
        var here = Last(state^, ready).run()
        var there = loop.finish(pending^, "last owners")
        checks.that(here + there == 1, "one traversal")
        checks.that(upgradeweak(weak) is None, "no promotion after last release")
        checks.that(cell(sharedvalue(ends)[]).load() == 1, "one payload release")


struct Adds(Work):
    """Copies its owner and its weak owner many times, and adds to the list behind the lock."""
    comptime Result = Int
    var state: Shared[State, True]
    var number: Int

    def __init__(out self, state: Shared[State, True], number: Int):
        self.state = state.copy()
        self.number = number

    def run(deinit self) raises -> Int:
        var weak = weakof(self.state)
        var found = 0
        for i in range(2000):
            var owner = self.state.copy()
            var up = upgradeweak(weak)
            found += 1 if up is not None else 0
            try:
                var held = lockmutex(sharedvalue(owner)[].total, "work")
                held.at().append(self.number * 2000 + i)
                held^.release()
            except failure:
                raise Error(failure.text)
        return found


def ended(mut loop: Loop, var pending: Pending[Int]) -> Int:
    try:
        return loop.finish(pending^, "threads")
    except failure:
        print("wrong:", failure.text)
        return 0


def threads(mut checks: Checks, mut loop: Loop) raises Failure:
    var ends = Shared[Atomic[Int64], True](Atomic[Int64](0))
    var state = Shared[State, True](State(ends))
    var weak = weakof(state)
    var all = List[Pending[Int]]()
    for number in range(8):
        all.append(loop.work(Adds(state, number)))
    var found = 0
    while len(all) > 0:
        found += ended(loop, all.pop())
    all^.deinit_with(gone)
    checks.that(found == 16000, "a weak owner on another thread")
    var held = lockmutex(sharedvalue(state)[].total, "main")
    var seen = List[Bool](length=16000, fill=False)
    for value in held.at():
        seen[value] = True
    var right = 0
    for there in seen:
        right += 1 if there else 0
    checks.that(right == 16000 and len(held.at()) == 16000, "every value once")
    held^.release()
    checks.that(cell(sharedvalue(ends)[]).load() == 0, "the owner here is left")
    endvalue(state^)
    checks.that(upgradeweak(weak) is None and cell(sharedvalue(ends)[]).load() == 1, "it ends once")


def gone(var pending: Pending[Int]):
    """The list is empty, so nobody calls it."""
    var loop = Loop()
    pending^.close(loop)
    try:
        loop^.end()
    except failure:
        print(failure.text)


def main():
    var checks = Checks()
    var inputs = argv()
    var count = inputs[1] if len(inputs) > 1 else String()
    var exposed = len(inputs) > 2
    counters[False](checks, String() if exposed else count)
    counters[True](checks, count if exposed else String())
    cells(checks)
    var loop = Loop()
    owners(checks)
    failingpayload(checks)
    try:
        locks[False](checks)
        locks[True](checks)
        threads(checks, loop)
        lastowners(checks, loop)
    except failure:
        checks.that(False, failure.text)
    try:
        loop^.end()
    except failure:
        checks.that(False, failure.text)
    print(checks.count, "checks")
    if checks.wrong != 0:
        exit(1)
