# The two counts at the beginning of a block that several owners share: the strong owners, then the weak ones. All strong owners
# together have one weak count. `atomic` is false if no owner of the block can reach another thread.

from std.atomic import Atomic, Ordering
from std.os import abort

comptime Counts = Pointer[UInt32, MutUntrackedOrigin]


@always_inline
def shared(count: Counts) -> ref[MutUntrackedOrigin] Atomic[UInt32]:
    # Atomic access uses the aligned shared counter representation.
    return count.unsafe_bitcast[Atomic[UInt32]]()[]


@always_inline
def addowner[atomic: Bool](count: Counts):
    var previous: UInt32
    comptime if atomic:
        previous = shared(count).fetch_add[ordering=Ordering.relaxed](1)
    else:
        previous = count[]
        count[] += 1
    if previous == 0:
        abort("a defect of the compiler: adding an owner after the last release")
    # Concurrent increments have the upper half of the range until abort stops the process.
    if previous >= 0x80000000:
        abort("too many owners")


@always_inline
def leaveowner[atomic: Bool](count: Counts) -> Bool:
    """One owner less. Whether it was the last one."""
    comptime if atomic:
        return shared(count).fetch_sub[ordering=Ordering.acquire_release](1) == 1
    else:
        count[] -= 1
        return count[] == 0


@always_inline
def addunlessgone[atomic: Bool](count: Counts) -> Bool:
    """One owner more, unless there is none any more, in one step with the test."""
    comptime if atomic:
        var seen = shared(count).load()
        while seen != 0:
            if seen >= 0x80000000:
                abort("too many owners")
            if shared(count).compare_exchange(seen, seen + 1):
                return True
        return False
    else:
        if count[] == 0:
            return False
        if count[] >= 0x80000000:
            abort("too many owners")
        count[] += 1
        return True


@always_inline
def leaveblock[atomic: Bool](counts: Counts):
    """One weak owner less. The last one frees the block."""
    # The second counter owns the allocation after the last strong release.
    if leaveowner[atomic](counts.unsafe_offset(1)):
        counts.unsafe_free()
