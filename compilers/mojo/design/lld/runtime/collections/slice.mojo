def exchangeat[T: Movable, //, O: MutOrigin](view: Span[T, O], first: UInt32, second: UInt32, place: StaticString) raises Failure:
    """Accept the caller's mutable span. Check both positions before changing either one."""
    ...


def viewlist[T: Movable, //, O: Origin](ref[O] list: List[T]) -> Span[T, O]:
    """The original list backs the entire view. Its storage stays in place through the last read or change."""
    ...


def viewarray[T: Movable, count: Int, //, O: Origin](ref[O] array: Array[T, count]) -> Span[T, O]:
    """Keep the array alive for every element access."""
    ...

# All projections preserve the parent span origin and its mutability.
def checkindex(at: UInt32, count: UInt32, place: StaticString) raises Failure:
    """Reject an index at or beyond count, with the supplied failure location."""
    ...

def checkedelement[T: AnyType, o: Origin](values: Span[T, o], at: UInt32, place: StaticString) raises Failure -> ref[o] T:
    """Check bounds before returning a reference to the existing element."""
    ...

def acknowledgedindex[T: AnyType, o: Origin](view: Span[T, o], at: Int) -> ref[o] T:
    """Only an already proven in-range index can enter the unchecked projection at this boundary."""
    ...

# Record a checked half-open interval with an independent failure flag.
struct PartBounds(ImplicitlyCopyable):
    var start: UInt32
    var end: UInt32
    var failed: Bool

    def __init__(out self, start: UInt32, end: UInt32, count: UInt32):
        """Require start no greater than end and end no greater than count. On failure set both native indices to zero."""
        ...

def partbounds(start: UInt32, end: UInt32, count: UInt32) -> PartBounds:
    """Validate both endpoints for this exact span length."""
    ...

def safepart[
    T: AnyType, mutable: Bool, //, O: Origin[mut=mutable]
](view: Span[T, O], limits: PartBounds) -> Span[T, O]:
    """Slice only at the validated bounds, which are safe even on the failed path."""
    ...

def partof[
    T: AnyType, mutable: Bool, //, O: Origin[mut=mutable]
](view: Span[T, O], start: UInt32, end: UInt32, place: StaticString) raises Failure -> Span[T, O]:
    """Report reversed order before out-of-bounds. Return the validated half-open span on success."""
    ...

def partfrom[
    T: AnyType, mutable: Bool, //, O: Origin[mut=mutable]
](view: Span[T, O], start: UInt32, place: StaticString) raises Failure -> Span[T, O]:
    """Permit an empty suffix at the end and fail beyond it."""
    ...

def splitcheck(at: UInt32, count: UInt32, place: StaticString) raises Failure:
    """Allow endpoints from zero through count inclusive. Reject the split before either projection on failure."""
    ...

def firstpart[T: AnyType, mutable: Bool, //, O: Origin[mut=mutable]](view: Span[T, O], at: UInt32) -> Span[T, O]:
    """After splitcheck return the prefix ending just before at."""
    ...

def secondpart[T: AnyType, mutable: Bool, //, O: Origin[mut=mutable]](view: Span[T, O], at: UInt32) -> Span[T, O]:
    """After the same splitcheck return the disjoint suffix beginning at at."""
    ...
