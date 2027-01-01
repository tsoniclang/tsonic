def putbits[T: AnyType, count: Int, //, O: ImmOrigin](mut words: Array[UInt64, count], source: Pointer[T, O]):
    """Keep the source origin through the bounded copy of the live inline value."""
    ...


def unionarm[count: Int, O: Origin, //, T: AnyType](ref[O] words: Array[UInt64, count]) -> ref[O] T:
    """The selected tag proves the active arm. Words own either the inline value or its one allocation."""
    ...
