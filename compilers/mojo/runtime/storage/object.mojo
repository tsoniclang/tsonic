# Objects whose type only a number says: the environment of a function value, and the object of an interface value.


from .block import freeblock, makeblock
from .place import Around, Change, Read


@always_inline
def objectof[T: AnyType](ref place: T) -> Pointer[NoneType, Read]:
    """The address of an object without its type."""
    # The dispatch table keeps the concrete type of this borrowed receiver.
    return Pointer(to=place).unsafe_mut_cast[False]().unsafe_bitcast[NoneType]().unsafe_origin_cast[Read]()


@always_inline
def noobject() -> Pointer[NoneType, Read]:
    """For a function without an environment."""
    # An absent receiver is never dereferenced.
    return Pointer[NoneType, Read].unsafe_dangling()


def newobject[T: Movable](var value: T) -> Pointer[NoneType, Read]:
    """The object in a block of its own."""
    # The concrete drop entry travels with the erased owned block.
    return makeblock(value^).unsafe_bitcast[NoneType]().unsafe_mut_cast[False]().unsafe_origin_cast[Read]()


@always_inline
def known[T: AnyType](object: Pointer[NoneType, _]) -> Pointer[T, Change]:
    """The object with its own type."""
    # Dispatch selects the concrete receiver and its permitted access.
    return object.unsafe_bitcast[T]().unsafe_mut_cast[True]().unsafe_origin_cast[Change]()


@always_inline
def viewobject[T: AnyType](view: Span[T, _]) -> Pointer[NoneType, Read]:
    """The first element of a slice without its type. The count is stored beside it."""
    # The borrowed slice carries its element count separately.
    return view.unsafe_ptr().unsafe_mut_cast[False]().unsafe_bitcast[NoneType]().unsafe_origin_cast[Read]()


@always_inline
def knownview[T: AnyType](object: Pointer[NoneType, _], count: UInt32) -> Span[T, Read]:
    """The slice with its own type."""
    # The adapter supplies the same element type and extent as the original view.
    return Span[T, Read](unsafe_ptr=object.unsafe_bitcast[T]().unsafe_mut_cast[False]().unsafe_origin_cast[Read](), length=Int(count))


def takeobject[T: Movable](object: Pointer[NoneType, _]) -> T:
    """The object out of its block, which is freed."""
    # The consuming adapter uniquely owns the concrete block.
    var at = known[T](object).unsafe_origin_cast[MutUntrackedOrigin]()
    var value = at.unsafe_take_pointee()
    freeblock(at)
    return value^
