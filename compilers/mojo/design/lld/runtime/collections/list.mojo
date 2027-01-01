# The caller of clear holds the list exclusively. Only elements with a planned end use this path.
def drainlist[T: Movable](mut list: List[T]) -> List[T]:
    """Replace the whole list with an empty list of the same capacity. The caller owns and ends all old elements even when one end fails."""
    ...

# Plan all lengths at native width. The maximum logical count is UInt32.max.
def numerictable[D: DType](digits: StaticString) -> List[Scalar[D]]:
    """Construct a numeric list from checked hexadecimal bits independently of host byte order."""
    ...

def checkedcount(count: Int) -> Int:
    """Reject a nonnegative count exceeding UInt32.max before any mutation or narrowing."""
    ...

def appendone[T: Movable](mut list: List[T], var value: T):
    """Check growth and transfer one value to the end."""
    ...

def insertone[T: Movable](mut list: List[T], at: Int, var value: T):
    """Check growth before transferring to the validated position. Preserve the relative order of the existing elements."""
    ...

def poplast[T: Movable](mut list: List[T]) -> Optional[T]:
    """Return absence on an empty list, otherwise remove and transfer the last live element."""
    ...

def removeat[T: Movable](mut list: List[T], at: UInt32, place: StaticString) raises Failure -> T:
    """Fail at the supplied site for an invalid position before changing the list. Transfer exactly one element."""
    ...

def resizelist[T: Copyable & Deinitable](mut list: List[T], count: UInt32, value: T):
    """For a shorter length end the discarded suffix. For growth copy the fill value into the new positions."""
    ...

def appendcopied[T: Copyable, //, O: ImmOrigin](mut list: List[T], view: Span[T, O]):
    """Check the total length before copying the disjoint view in order. When room is provided reserve that many additional positions."""
    ...

def appendcopied[T: Copyable, //, O: ImmOrigin](mut list: List[T], room: UInt32, view: Span[T, O]):
    """Check the total length before copying the disjoint view in order. When room is provided reserve that many additional positions."""
    ...

def beginsuffix[T: Copyable, //, O: ImmOrigin](mut suffix: List[T], room: UInt32, prefix: Span[T, O]):
    """Check prefix plus room at the spread site. Reserve the private suffix without copying the prefix."""
    ...

def appendlist[T: Movable](mut list: List[T], var other: List[T]):
    """Transfer every element of the consumed list in order after checking the count. Include the requested extra room in the reservation."""
    ...

def appendlist[T: Movable](mut list: List[T], room: UInt32, var other: List[T]):
    """Transfer every element of the consumed list in order after checking the count. Include the requested extra room in the reservation."""
    ...

def appendarray[T: Movable, count: Int](mut list: List[T], room: UInt32, var other: Array[T, count]):
    """Check growth and room, then move each array element once in index order."""
    ...

def takeelement[T: Movable, //, O: MutOrigin](view: Span[T, O], at: UInt32) -> Optional[T]:
    """Transfer one live element at a valid index and mark that place vacant. Return absence beyond the span."""
    ...

def endgap[T: Deinitable & Movable, //, O: MutOrigin](view: Span[T, O], first: UInt32, after: UInt32 = 0xffff_ffff):
    """Consume only the live part of the half-open interval, clipped to the view and visited in reverse."""
    ...

def skippedof[T: Movable, //, O: MutOrigin](view: Span[T, O], gaps: List[UInt32], tail: Int = 0) -> List[T]:
    """Transfer disjoint half-open gaps in the supplied order, clipping to the view. Tail reserves space without claiming another element."""
    ...

def skippedfrom[T: Movable, //, O: MutOrigin](view: Span[T, O], gaps: List[UInt32], width: UInt32) -> List[T]:
    """Take the disjoint gaps below width and then the remaining suffix, leaving each taken slot vacant."""
    ...

def tailof[T: Movable, //, O: MutOrigin](view: Span[T, O], width: UInt32) -> List[T]:
    """Transfer the remaining suffix beginning at width, or produce an empty list if width reaches the end."""
    ...

def spentlist[T: Movable](var list: List[T]):
    """Free storage only after all occupants have been moved or ended."""
    ...

def changed[T: Movable, count: Int, changes: Int](
    var array: Array[T, count], at: Array[UInt32, changes], var values: Array[T, changes]
) -> Array[T, count] where conforms_to(T, Deinitable):
    """Apply the replacements to a zero-filled array at validated indices in order. Move each replacement once and retire the empty shell."""
    ...

def reserveadditional[T: Movable](mut list: List[T], extra: UInt32):
    """Check the final count before reserving extra capacity. Abort on an unrepresentable total before modifying the list."""
    ...

def spreadroom[T: Movable](mut list: List[T], extra: UInt32, count: Int):
    """Validate the full spread and all trailing positions together before reserving them."""
    ...

def detachafter[T: Movable](mut list: List[T], count: UInt32) -> List[T]:
    """Transfer the suffix beyond count into a new list in source order before any end observes the shortened list."""
    ...

def duplicate[T: Copyable](value: T) -> T:
    """Return a native copy while preserving the input."""
    ...

def enddetached[T: Movable & Deinitable](var rest: List[T]):
    """Consume the detached list from the last element to the first."""
    ...
