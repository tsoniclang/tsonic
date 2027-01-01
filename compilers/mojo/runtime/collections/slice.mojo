# Arrays and lists as slices, and the parts of a slice.

from .fault import Failure, bounds, wrongorder


@always_inline
def viewlist[T: Movable, //, O: Origin](ref[O] list: List[T]) -> Span[T, O]:
    """All elements of a list."""
    # The span covers just the live elements of this borrow.
    return Span(list).unsafe_origin_cast[O]()


@always_inline
def viewarray[T: Movable, count: Int, //, O: Origin](ref[O] array: Array[T, count]) -> Span[T, O]:
    """All elements of an array."""
    # The span covers just the live elements of this borrow.
    return Span(array).unsafe_origin_cast[O]()


@always_inline
def readview[T: AnyType, //, O: MutOrigin](view: Span[T, O]) -> Span[T, ImmOrigin(O)]:
    """From a slice for change to one for reading."""
    return view


@always_inline
def checkindex(at: UInt32, count: UInt32, place: StaticString) raises Failure:
    if at >= count:
        raise bounds(place)


@always_inline
def checkedelement[T: AnyType, o: Origin](values: Span[T, o], at: UInt32, place: StaticString) raises Failure -> ref[o] T:
    if Int(at) >= len(values):
        raise bounds(place)
    return values[Int(at)]


@always_inline
def acknowledgedindex[T: AnyType, o: Origin](view: Span[T, o], at: Int) -> ref[o] T:
    # Row 22. Only the caller's acknowledged Bound supplies this exact view and in-range index.
    # The result borrows the same span with unchanged access. Test builds use the checked path.
    return view.unsafe_get(at)


struct PartBounds(ImplicitlyCopyable):
    var start: UInt32
    var end: UInt32
    var failed: Bool

    @always_inline
    def __init__(out self, start: UInt32, end: UInt32, count: UInt32):
        self.failed = start > end or end > count
        self.start = 0 if self.failed else start
        self.end = 0 if self.failed else end


@always_inline
def partbounds(start: UInt32, end: UInt32, count: UInt32) -> PartBounds:
    return PartBounds(start, end, count)


@always_inline
def safepart[
    T: AnyType, mutable: Bool, //, O: Origin[mut=mutable]
](view: Span[T, O], limits: PartBounds) -> Span[T, O]:
    # PartBounds substitutes an empty range for invalid endpoints.
    return view[Int(limits.start):Int(limits.end)]


@always_inline
def partof[
    T: AnyType, mutable: Bool, //, O: Origin[mut=mutable]
](view: Span[T, O], start: UInt32, end: UInt32, place: StaticString) raises Failure -> Span[T, O]:
    var limits = partbounds(start, end, UInt32(len(view)))
    if limits.failed:
        if start > end:
            raise wrongorder(place)
        raise bounds(place)
    return safepart(view, limits)


@always_inline
def partfrom[
    T: AnyType, mutable: Bool, //, O: Origin[mut=mutable]
](view: Span[T, O], start: UInt32, place: StaticString) raises Failure -> Span[T, O]:
    var count = UInt32(len(view))
    var limits = partbounds(start, count, count)
    if limits.failed:
        raise bounds(place)
    return safepart(view, limits)


@always_inline
def splitcheck(at: UInt32, count: UInt32, place: StaticString) raises Failure:
    if partbounds(at, count, count).failed:
        raise bounds(place)


@always_inline
def firstpart[T: AnyType, mutable: Bool, //, O: Origin[mut=mutable]](view: Span[T, O], at: UInt32) -> Span[T, O]:
    # splitcheck limits the prefix to the current view.
    return view[:Int(at)]


@always_inline
def secondpart[T: AnyType, mutable: Bool, //, O: Origin[mut=mutable]](view: Span[T, O], at: UInt32) -> Span[T, O]:
    # The checked split leaves exactly length minus offset elements.
    return view[Int(at):]


def exchangeat[T: Movable, //, O: MutOrigin](
    view: Span[T, O], first: UInt32, second: UInt32, place: StaticString,
) raises Failure:
    if Int(first) >= len(view) or Int(second) >= len(view):
        raise bounds(place)
    if first != second:
        # Both indices are checked above and equal indices need no exchange.
        try:
            view.swap_elements(Int(first), Int(second))
        except:
            raise bounds(place)
