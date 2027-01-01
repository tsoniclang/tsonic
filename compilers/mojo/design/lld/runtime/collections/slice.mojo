def exchangeat[T: Movable, //, O: MutOrigin](view: Span[T, O], first: UInt32, second: UInt32, place: StaticString) raises Failure:
    """Accept the caller's mutable span. Check both positions before changing either one."""
    ...


def viewlist[T: Movable, //, O: Origin](ref[O] list: List[T]) -> Span[T, O]:
    """The original list backs the entire view. Its storage stays in place through the last read or change."""
    ...


def viewarray[T: Movable, count: Int, //, O: Origin](ref[O] array: Array[T, count]) -> Span[T, O]:
    """Keep the array alive for every element access."""
    ...


def readview[T: AnyType, //, O: MutOrigin](view: Span[T, O]) -> Span[T, ImmOrigin(O)]:
    """Restrict access to read while preserving the carried element origin."""
    ...
