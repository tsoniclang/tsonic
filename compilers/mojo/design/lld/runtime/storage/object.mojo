# LLD. A dispatch loan through a field must still prevent moving the
# owning String before its last use. The dispatch table supplies T.
def objectof[T: AnyType, //, O: ImmOrigin](ref[O] place: T) -> Pointer[NoneType, O]:
    """Erase only the pointee type. Preserve O from the declaring receiver."""
    ...
