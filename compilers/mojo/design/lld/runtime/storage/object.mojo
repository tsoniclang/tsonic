# LLD. A dispatch loan through a field must still prevent moving the
# owning String before its last use. The dispatch table supplies T.
def objectof[T: AnyType, //, O: ImmOrigin](ref[O] place: T) -> Pointer[NoneType, O]:
    """Erase only the pointee type. Preserve O from the declaring receiver."""
    ...


def noobject() -> Pointer[NoneType, ImmUntrackedOrigin]:
    """No receiver. The address is never read."""
    ...


def newobject[T: Movable](var value: T) -> Pointer[NoneType, ImmUntrackedOrigin]:
    """The new allocation belongs to its descriptor until the consuming dispatch. The descriptor alone gives no grant to write."""
    ...


def known[O: Origin, //, T: AnyType](object: Pointer[NoneType, O]) -> type_of(object.unsafe_bitcast[T]().unsafe_mut_cast[True]()):
    """Dispatch has proved the concrete type and access. Keep the receiver lifetime."""
    ...


def viewobject[T: AnyType, //, O: Origin](view: Span[T, O]) -> Pointer[NoneType, ImmOrigin(O)]:
    """Carry the element origin alongside the separately stored length."""
    ...


def knownview[O: Origin, //, T: AnyType](object: Pointer[NoneType, O], count: UInt32) -> Span[T, ImmOrigin(O)]:
    """Recover exactly that extent with the receiver origin."""
    ...

def takeobject[T: Movable](object: Pointer[NoneType, _]) -> T:
    """The consuming adapter owns this exact concrete block. Take its occupant once and free the vacated block."""
    ...
