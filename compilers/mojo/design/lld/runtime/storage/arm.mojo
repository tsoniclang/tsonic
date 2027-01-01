def unionarm[count: Int, O: Origin, //, T: AnyType](ref[O] words: Array[UInt64, count]) -> ref[O] T:
    """The selected tag proves the active arm. Words own either the inline value or its one allocation."""
    ...

def putarm[T: Movable, count: Int](mut words: Array[UInt64, count], var value: T):
    """Require vacant words of sufficient capacity. Transfer T inline if UInt64 alignment suffices, otherwise transfer a pointer to its one owned block. Publish the matching tag before use."""
    ...

def unpackarm[T: Movable](mut words: Array[UInt64, _]) -> T:
    """The tag selects a live T and all loans have ended. Take it once, free any separate block after the take, and leave vacant words. A move of the words transferred that same block."""
    ...

def takearm[T: Movable](var parts: UnionParts[_]) -> T:
    """Consume the active parts through unpackarm. No other owner may use the words afterwards."""
    ...

# Tag zero denotes absence. Each transfer of the active representation retires the old owner.
# A payload requiring stronger alignment than a word must live in its own allocation.
comptime separate[T: AnyType] = align_of[T]() > align_of[UInt64]()

# The active arm owns the allocation until unpacking or planned cleanup.
comptime ArmPointer[T: AnyType] = Pointer[T, MutUntrackedOrigin]

def unionwords[*Ts: AnyType]() -> Int:
    """Reserve enough whole words for the largest inline payload or a single aligned pointer for a separate payload."""
    ...

# One tag and sufficient words to carry its active arm. Words outside the payload have no live values.
struct UnionParts[count: Int](Movable):
    var words: Array[UInt64, Self.count]
    var tag: UInt32

    def __init__(out self, tag: UInt32):
        """Establish the tag with zeroed storage. Initialize a nonempty arm before any read."""
        ...

def noarm() -> UnionParts[1]:
    """Construct the absent case without a payload obligation."""
    ...

def armof[T: Movable](var value: T, tag: UInt32) -> UnionParts[unionwords[T]()]:
    """Transfer a value into vacant words for the given nonzero tag."""
    ...

def maybearm[T: Movable](var value: Optional[T], tag: UInt32) -> UnionParts[unionwords[T]()]:
    """Transfer a present value to its tag or consume an empty optional as absence."""
    ...

def partsof[count: Int](words: Array[UInt64, count], tag: UInt32) -> UnionParts[count]:
    """The old union relinquishes its words with the tag. No duplicate owner survives a bitwise transfer."""
    ...

def wordsin[count: Int](parts: UnionParts[_]) -> Array[UInt64, count]:
    """Only after proving the arm fits, transfer the common prefix and zero any new padding. The old representation must be retired."""
    ...

def optionalof[T: Movable](var parts: UnionParts[_], tag: UInt32) -> Optional[T]:
    """Return absence for zero, unpack the selected arm once for a matching tag, and reject any other active tag."""
    ...
