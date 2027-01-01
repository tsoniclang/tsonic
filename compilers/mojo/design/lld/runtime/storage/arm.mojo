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
