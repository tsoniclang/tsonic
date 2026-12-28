# What a list needs beside the functions of Mojo.

from std.memory import unsafe_memcpy
from std.os import abort
from std.traits import is_trivially_movable

from .fault import Failure, bounds
from .place import Change, Planned, Read, endvalue, exchangeplace, forget, takefrom
from .slice import viewarray


@always_inline
def checkedcount(count: Int) -> Int:
    # All terms are nonnegative UInt32 lengths added at native width.
    if count > 0xffffffff:
        abort("collection too large")
    return count


@always_inline
def appendone[T: Movable](mut list: List[T], var value: T):
    _ = checkedcount(len(list) + 1)
    list.append(value^)


@always_inline
def insertone[T: Movable](mut list: List[T], at: Int, var value: T):
    _ = checkedcount(len(list) + 1)
    list.insert(at, value^)


@always_inline
def poplast[T: Movable](mut list: List[T]) -> Optional[T]:
    if len(list) == 0:
        return None
    return list.pop()


def removeat[T: Movable](mut list: List[T], at: UInt32, place: StaticString) raises Failure -> T:
    if Int(at) >= len(list):
        raise bounds(place)
    return list.pop(Int(at))


def drainlist[T: Movable](ref list: List[T]) -> List[T]:
    """Keep the reservation even when ending an element fails."""
    return exchangeplace(list, List[T](capacity=list.capacity()))


def clearplanned[T: Planned](mut list: List[T]) raises T.Error:
    """From the last element to the first. The memory stays."""
    shrinkplanned(list, 0)


def shrinkplanned[T: Planned](mut list: List[T], count: Int) raises T.Error:
    var pending: Optional[T.Error] = None
    while len(list) > count:
        var last = list.pop()
        try:
            last^.release()
        except error:
            pending = error^
    if pending:
        raise pending.take()


def resizelist[T: Copyable & Deinitable](mut list: List[T], count: UInt32, value: T):
    if Int(count) <= len(list):
        list.shrink(Int(count))
    else:
        list.resize(Int(count), value)


def resizeplanned[T: Planned & Copyable](mut list: List[T], count: UInt32, value: T) raises T.Error:
    if Int(count) <= len(list):
        shrinkplanned(list, Int(count))
        return
    list.reserve(Int(count))
    while len(list) < Int(count):
        list.append(value.copy())


def resizecut[T: Copyable](mut list: List[T], count: UInt32, value: T) -> List[T]:
    """The elements that are too many, for a release by steps."""
    var rest: List[T] = []
    if Int(count) >= len(list):
        list.reserve(Int(count))
        while len(list) < Int(count):
            list.append(value.copy())
        return rest^
    rest.reserve(len(list) - Int(count))
    while len(list) > Int(count):
        rest.append(list.pop())
    rest.reverse()
    return rest^


# Appending. `room` is the number of single elements that still come after these.


def appendcopied[T: Copyable](mut list: List[T], view: Span[T, Read]):
    # In-place growth keeps the geometric policy of the native list.
    _ = checkedcount(len(list) + len(view))
    list.extend(view)


def appendcopied[T: Copyable](mut list: List[T], room: UInt32, view: Span[T, Read]):
    spreadroom(list, room, len(view))
    list.extend(view)


@always_inline
def beginsuffix[T: Copyable](mut suffix: List[T], room: UInt32, prefix: Span[T, Read]):
    # Check the original spread now. Only the later fills need private storage.
    _ = checkedcount(len(prefix) + Int(room))
    suffix.reserve(Int(room))


def appendlist[T: Movable](mut list: List[T], var other: List[T]):
    var size = checkedcount(len(list) + len(other))
    if size > list.capacity():
        list.reserve(max(size, min(Int(0xffffffff), 2 * list.capacity())))
    list.extend(other^)


def appendlist[T: Movable](mut list: List[T], room: UInt32, var other: List[T]):
    spreadroom(list, room, len(other))
    list.extend(other^)


def appendarray[T: Movable, count: Int](mut list: List[T], room: UInt32, var other: Array[T, count]):
    spreadroom(list, room, count)
    appendmoved(list, viewarray(other))
    forget(other^)


# The caller reserved the tail. Nothing can fail between growing and initializing it.
def appendmoved[T: Movable](mut list: List[T], view: Span[T, Change]):
    if len(view) == 0:
        return
    comptime if conforms_to(T, Deinitable & Movable):
        comptime if is_trivially_movable[T]:
            var start = len(list)
            list.resize(unsafe_uninit_length=start + len(view))
            unsafe_memcpy(dest=list.unsafe_ptr().unsafe_offset(start), src=view.unsafe_ptr(), count=len(view))
            return
    for i in range(len(view)):
        list.append(takefrom(view[i]))


# Taking an array or a list apart. The places of what these functions give are empty, so the owner has to end in `forget` or
# `spentlist`.


@always_inline
def takeelement[T: Movable](view: Span[T, Change], at: UInt32) -> Optional[T]:
    if Int(at) >= len(view):
        return None
    return takefrom(view[Int(at)])


def endgap[T: Deinitable & Movable](view: Span[T, Change], first: UInt32, after: UInt32 = 0xffff_ffff):
    """Only the unclaimed half-open range still contains native values."""
    var i = min(len(view), Int(after))
    while i > Int(first):
        i -= 1
        endvalue(takefrom(view[i]))


def skippedof[T: Movable](view: Span[T, Change], gaps: List[UInt32], tail: Int = 0) -> List[T]:
    """Take disjoint [first, after) intervals, clipped to the source."""
    var size = tail
    for i in range(0, len(gaps), 2):
        size += min(Int(gaps[i + 1]), len(view)) - min(Int(gaps[i]), len(view))
    var skipped = List[T](capacity=size)
    for i in range(0, len(gaps), 2):
        for at in range(Int(gaps[i]), min(Int(gaps[i + 1]), len(view))):
            skipped.append(takefrom(view[at]))
    return skipped^


def skippedfrom[T: Movable](view: Span[T, Change], gaps: List[UInt32], width: UInt32) -> List[T]:
    """The elements at these positions, and then those from `width` on."""
    var skipped = skippedof(view, gaps, max(len(view) - Int(width), 0))
    for i in range(Int(width), len(view)):
        # The loop visits only the suffix after the skipped prefix.
        skipped.append(takefrom(view[i]))
    return skipped^


def tailof[T: Movable](view: Span[T, Change], width: UInt32) -> List[T]:
    """The elements from `width` on."""
    var tail = List[T](capacity=max(len(view) - Int(width), 0))
    for i in range(Int(width), len(view)):
        # Each remaining element moves exactly once before the source ends.
        tail.append(takefrom(view[i]))
    return tail^


@always_inline
def spentlist[T: Movable](var list: List[T]):
    """Frees the block of a list whose places are all empty."""
    list^.deinit_with(forget[T])


# Constants.


def changed[T: Movable, count: Int, changes: Int](
    var array: Array[T, count], at: Array[UInt32, changes], var values: Array[T, changes]
) -> Array[T, count] where conforms_to(T, Deinitable):
    """An array of zero values with other elements at these positions."""
    for i in range(changes):
        array[Int(at[i])] = takefrom(values[i])
    forget(values^)
    return array^


@always_inline
def reserveadditional[T: Movable](mut list: List[T], extra: UInt32):
    list.reserve(checkedcount(len(list) + Int(extra)))


@always_inline
def spreadroom[T: Movable](mut list: List[T], extra: UInt32, count: Int):
    var required = checkedcount(len(list) + count + Int(extra))
    if required > list.capacity():
        list.reserve(max(required, min(Int(0xffffffff), 2 * list.capacity())))


def detachafter[T: Movable](mut list: List[T], count: UInt32) -> List[T]:
    """No element end can observe a partially detached suffix."""
    var rest = List[T]()
    if len(list) > Int(count):
        rest.reserve(len(list) - Int(count))
        while len(list) > Int(count):
            rest.append(list.pop())
        rest.reverse()
    return rest^


@always_inline
def duplicate[T: Copyable](value: T) -> T:
    return value.copy()


def enddetached[T: Movable & Deinitable](var rest: List[T]):
    while len(rest) > 0:
        endvalue(rest.pop())
