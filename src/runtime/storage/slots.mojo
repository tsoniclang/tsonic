# LLD 10. The owner of holes has no way to infer the live set from a count.
from std.memory.alloc import unsafe_alloc
from std.os import abort
from std.sys import align_of, is_defined, size_of
from std.atomic import Atomic, Ordering
from .place import Change, Read, lend, lendmut, lendstate

comptime _checked = is_defined["TSONIC_CHECK_RAW"]()
comptime _Live = List[Bool] if _checked else NoneType


struct Slots[T: Movable](Movable):
    var base: Pointer[Self.T, MutUntrackedOrigin]
    var capacity: UInt32
    var live: _Live

    def __init__(out self, count: UInt32):
        comptime stride = size_of[Self.T]()
        comptime alignment = align_of[Self.T]()
        comptime assert alignment > 0 and (alignment & (alignment - 1)) == 0
        comptime assert stride % alignment == 0
        self.capacity = count
        self.base = type_of(self.base).unsafe_dangling()
        comptime if stride > 0:
            if Int(count) > 0x7fff_ffff_ffff_ffff // stride:
                abort("block too large")
            if count != 0:
                # Positive, representable length with the element's natural alignment.
                self.base = unsafe_alloc[Self.T](Int(count)).unsafe_origin_cast[MutUntrackedOrigin]()
        comptime if _checked:
            self.live = List[Bool](length=Int(count), fill=False)
        else:
            self.live = None

    def __deinit__(deinit self):
        comptime if _checked:
            for bit in self.live:
                if bit:
                    abort("live value in a released block")
        comptime if size_of[Self.T]() > 0:
            if self.capacity != 0:
                # The original allocator owns the allocation. No slot is live.
                self.base.unsafe_free()

    @always_inline
    def check(self, start: UInt32, count: UInt32):
        if start > self.capacity or count > self.capacity - start:
            abort("block range outside allocation")

    @always_inline
    def expect(self, at: UInt32, state: Bool):
        comptime if _checked:
            if self.live[Int(at)] != state:
                abort("invalid block slot state")

    @always_inline
    def address(self, at: UInt32) -> Pointer[Self.T, MutUntrackedOrigin]:
        # All users check the entire range before computing its first address.
        comptime if size_of[Self.T]() == 0:
            return self.base
        else:
            return self.base.unsafe_offset(Int(at))


@always_inline
def slotcount[T: Movable](block: Slots[T]) -> UInt32:
    return block.capacity


@always_inline
def putslot[T: Movable](mut block: Slots[T], at: UInt32, var item: T):
    block.check(at, 1)
    block.expect(at, False)
    # Empty storage is initialized by this move.
    block.address(at).unsafe_write(item^)
    comptime if _checked:
        block.live[Int(at)] = True


@always_inline
def readslot[T: Movable](block: Slots[T], at: UInt32) -> Pointer[T, Read]:
    block.check(at, 1)
    block.expect(at, True)
    # The caller retains the owner and the read grant.
    return block.address(at).unsafe_mut_cast[False]().unsafe_origin_cast[Read]()


@always_inline
def editslot[T: Movable](mut block: Slots[T], at: UInt32) -> Pointer[T, Change]:
    block.check(at, 1)
    block.expect(at, True)
    # The change grant excludes relocation and other accesses to this element.
    return block.address(at).unsafe_origin_cast[Change]()


@always_inline
def takeslot[T: Movable](mut block: Slots[T], at: UInt32) -> T:
    block.check(at, 1)
    block.expect(at, True)
    comptime if _checked:
        block.live[Int(at)] = False
    # End uses the returned value. Its failure cannot make the slot live again.
    return block.address(at).unsafe_take_pointee()


def transferslots[T: Movable](
    mut dst: Slots[T], to: UInt32, mut src: Slots[T], start: UInt32, count: UInt32
):
    src.check(start, count)
    dst.check(to, count)
    comptime if _checked:
        for i in range(Int(count)):
            src.expect(start + UInt32(i), True)
            dst.expect(to + UInt32(i), False)
    for i in range(Int(count)):
        var old = start + UInt32(i)
        var new = to + UInt32(i)
        # Distinct allocations, initialized source and vacant destination.
        dst.address(new).unsafe_write_move_from(src.address(old))
        comptime if _checked:
            src.live[Int(old)] = False
            dst.live[Int(new)] = True


def slideslots[T: Movable](mut block: Slots[T], to: UInt32, start: UInt32, count: UInt32):
    block.check(start, count)
    block.check(to, count)
    if count == 0 or start == to:
        return
    comptime if _checked:
        for i in range(Int(count)):
            block.expect(start + UInt32(i), True)
            var target = to + UInt32(i)
            if target < start or target - start >= count:
                block.expect(target, False)
    for i in range(Int(count)):
        var step = UInt32(i) if to < start else count - 1 - UInt32(i)
        var old = start + step
        var new = to + step
        # Direction vacates overlapping destinations before they are used.
        block.address(new).unsafe_write_move_from(block.address(old))
        comptime if _checked:
            block.live[Int(old)] = False
            block.live[Int(new)] = True


@fieldwise_init
struct Interior[T: Movable](Movable, Deinitable where conforms_to(T, Deinitable)):
    var value: Self.T


@always_inline
def opencell[T: Movable](var cell: Interior[T]) -> T:
    return cell.value^


@always_inline
def exclusivecell[T: Movable](mut cell: Interior[T]) -> Pointer[T, Change]:
    return lendmut(cell.value)


@always_inline
def accesscell[T: Movable](ref cell: Interior[T]) -> Pointer[T, Change]:
    # Raw authors must exclude conflicting grants to this one field.
    return lendmut(cell.value)


@always_inline
def inspectcell[T: Movable](ref cell: Interior[T]) -> Pointer[T, Read]:
    return lend(cell.value)


# std.atomic operates on Scalar. Keep pointers typed instead of round-tripping
# them through integer addresses. Every access goes through this same gate.
struct AddressWord[T: ImplicitlyCopyable & Deinitable & EqualityComparable](Movable):
    var busy: Atomic[UInt8]
    var value: Self.T

    def __init__(out self, value: Self.T):
        self.busy = Atomic[UInt8](0)
        self.value = value

    @always_inline
    def enter(ref self):
        var expected: UInt8 = 0
        while not lendstate(self.busy)[].compare_exchange[
            success_ordering=Ordering.sequential, failure_ordering=Ordering.relaxed
        ](expected, 1):
            expected = 0

    @always_inline
    def leave(ref self):
        lendstate(self.busy)[].store[ordering=Ordering.sequential](0)


@always_inline
def addressload[T: ImplicitlyCopyable & Deinitable & EqualityComparable](ref cell: AddressWord[T]) -> T:
    cell.enter()
    var old = cell.value
    cell.leave()
    return old


@always_inline
def addressexchange[T: ImplicitlyCopyable & Deinitable & EqualityComparable](
    ref cell: AddressWord[T], value: T
) -> T:
    cell.enter()
    var old = cell.value
    lendmut(cell.value)[] = value
    cell.leave()
    return old


@always_inline
def addressstore[T: ImplicitlyCopyable & Deinitable & EqualityComparable](ref cell: AddressWord[T], value: T):
    _ = addressexchange(cell, value)


@always_inline
def addresscompare[T: ImplicitlyCopyable & Deinitable & EqualityComparable](
    ref cell: AddressWord[T], expected: T, desired: T
) -> T:
    cell.enter()
    var old = cell.value
    if old == expected:
        lendmut(cell.value)[] = desired
    cell.leave()
    return old
