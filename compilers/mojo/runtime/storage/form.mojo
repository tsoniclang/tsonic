# The forms of a value whose type is a parameter: its read loan, `T | null`, and an arm of a union.

from std.builtin.rebind import downcast

from .block import Box, Lent


trait Family:
    """A type function: `F.Of[T]` is the type that it gives for T."""

    comptime Of[T: Movable]: Movable


trait Boxed(Movable):
    """A type that contains itself in place. As an arm of a union it is in a block of its own."""

    ...


comptime ItemOf[T: Movable]: Movable = downcast[
    downcast[T, Iterable].IteratorType[ImmStaticOrigin].Element, Movable
] if conforms_to(T, Iterable) else T

# T is the Optional of its own element. A list has an iterator too, and it is not the Optional of its element.
comptime nullable[T: Movable]: Bool = T == Optional[ItemOf[T]]

# What a union or an optional stores for the arm T.
comptime ArmOf[T: Movable]: Movable = Box[T] if conforms_to(T, Boxed) else T

# The type of `T | null`, with one absence also where T is nullable itself.
comptime Maybe[T: Movable]: Movable = T if nullable[T] else Optional[ArmOf[T]]

# The declared view comes before the value, because a union of numbers can be both.
comptime ShownOf[T: Movable, o: ImmOrigin]: ImplicitlyCopyable & Deinitable = StringSpan[o] if T == String else (
    downcast[T, Lent].Read[o] if conforms_to(T, Lent) else (
        downcast[T, ImplicitlyCopyable & Deinitable] if conforms_to(T, TrivialRegisterPassable) else Pointer[T, o]
    )
)

comptime ReadOf[T: Movable, o: ImmOrigin]: ImplicitlyCopyable & Deinitable = Optional[
    ShownOf[ItemOf[T], o]
] if nullable[T] else ShownOf[T, o]


@always_inline
def storearm[T: Movable, //](var value: T) -> ArmOf[T]:
    comptime if conforms_to(T, Boxed):
        return rebind_var[ArmOf[T]](Box[T](value^))
    else:
        return rebind_var[ArmOf[T]](value^)


@always_inline
def takestored[T: Movable](var value: ArmOf[T]) -> T:
    comptime if conforms_to(T, Boxed):
        return rebind_var[Box[T]](value^).take()
    else:
        return rebind_var[T](value^)


@always_inline
def instored[o: Origin, //, T: Movable](ref[o] value: ArmOf[T]) -> ref[o] T:
    """The place of the value in an arm."""
    comptime if conforms_to(T, Boxed):
        return rebind[Pointer[T, o]](Pointer(to=rebind[Box[T]](value).at()))[]
    else:
        return rebind[T](value)


@always_inline
def some[T: Movable, //](var value: T) -> Maybe[T]:
    comptime if nullable[T]:
        return rebind_var[Maybe[T]](value^)
    else:
        return rebind_var[Maybe[T]](Optional[ArmOf[T]](storearm(value^)))


@always_inline
def none[T: Movable]() -> Maybe[T]:
    comptime if nullable[T]:
        return rebind_var[Maybe[T]](Optional[ItemOf[T]](None))
    else:
        return rebind_var[Maybe[T]](Optional[ArmOf[T]](None))


@always_inline
def missing[T: Movable](value: Maybe[T]) -> Bool:
    comptime if nullable[T]:
        return not rebind[Optional[ItemOf[T]]](value)
    else:
        return not rebind[Optional[ArmOf[T]]](value)


@always_inline
def takesome[T: Movable](var value: Maybe[T]) -> T:
    """The value of `T | null` behind a test. Where T is nullable itself, the value is the whole."""
    comptime if nullable[T]:
        return rebind_var[T](value^)
    else:
        var whole = rebind_var[Optional[ArmOf[T]]](value^)
        var arm = whole.take()
        whole^.deinit_assert_empty()
        return takestored[T](arm^)


@always_inline
def insome[o: Origin, //, T: Movable](ref[o] value: Maybe[T]) -> ref[o] T:
    """The place of the value of `T | null` behind a test."""
    comptime if nullable[T]:
        return rebind[T](value)
    else:
        # The loan covers the whole optional, so nothing replaces its content while it lives.
        ref arm = rebind[Optional[ArmOf[T]]](value).value()
        return Pointer(to=instored[T](arm)).unsafe_origin_cast[o]()[]


@always_inline
def shown[T: Movable, //, o: ImmOrigin](ref[o] value: T) -> ShownOf[T, o]:
    comptime if T == String:
        return rebind_var[ShownOf[T, o]](rebind[StringSpan[o]](StringSpan(rebind[String](value))))
    elif conforms_to(T, Lent):
        return rebind_var[ShownOf[T, o]](downcast[T, Lent].lend(rebind[downcast[T, Lent]](value)))
    elif conforms_to(T, TrivialRegisterPassable):
        return rebind_var[ShownOf[T, o]](rebind[downcast[T, ImplicitlyCopyable & Deinitable]](value))
    else:
        return rebind_var[ShownOf[T, o]](Pointer(to=value))


@always_inline
def lendany[T: Movable, //, o: ImmOrigin](ref[o] value: T) -> ReadOf[T, o]:
    """The read loan of a value of a parameter type."""
    comptime if nullable[T]:
        ref whole = rebind[Optional[ItemOf[T]]](value)
        if not whole:
            return rebind_var[ReadOf[T, o]](Optional[ShownOf[ItemOf[T], o]](None))
        # The content of an optional has an origin of its own, and the loan covers the whole optional.
        ref inside = rebind[Pointer[ItemOf[T], o]](Pointer(to=whole.value()))[]
        return rebind_var[ReadOf[T, o]](Optional[ShownOf[ItemOf[T], o]](shown(inside)))
    else:
        return rebind_var[ReadOf[T, o]](shown(value))


@always_inline
def lendsome[T: Movable, o: ImmOrigin](ref[o] value: Maybe[T]) -> ReadOf[Maybe[T], o]:
    """The read loan of `T | null`. The arm of a type that contains itself is lent without its block."""
    return lendany(rebind[Pointer[Maybe[T], o]](Pointer(to=value))[])


@always_inline
def somelent[T: Movable, o: ImmOrigin](loan: ReadOf[T, o]) -> ReadOf[Maybe[T], o]:
    """The loan of a value as the loan of `T | null`."""
    comptime if nullable[T]:
        return rebind_var[ReadOf[Maybe[T], o]](loan)
    else:
        var inside = rebind[ShownOf[ItemOf[Maybe[T]], o]](loan)
        return rebind_var[ReadOf[Maybe[T], o]](Optional[ShownOf[ItemOf[Maybe[T]], o]](inside))


@always_inline
def nonelent[T: Movable, o: ImmOrigin = ImmStaticOrigin]() -> ReadOf[Maybe[T], o]:
    return rebind_var[ReadOf[Maybe[T], o]](Optional[ShownOf[ItemOf[Maybe[T]], o]](None))


@always_inline
def missinglent[T: Movable, o: ImmOrigin](loan: ReadOf[Maybe[T], o]) -> Bool:
    return not rebind[Optional[ShownOf[ItemOf[Maybe[T]], o]]](loan)


@always_inline
def insomelent[T: Movable, o: ImmOrigin](loan: ReadOf[Maybe[T], o]) -> ReadOf[T, o]:
    """The loan of the value behind a test. Where T is nullable itself, it is the whole loan."""
    comptime if nullable[T]:
        return rebind_var[ReadOf[T, o]](loan)
    else:
        return rebind_var[ReadOf[T, o]](rebind[Optional[ShownOf[ItemOf[Maybe[T]], o]]](loan).value())


@always_inline
def copyshown[T: Movable, o: ImmOrigin](loan: ShownOf[T, o]) -> T:
    comptime if T == String:
        return rebind_var[T](String(rebind[StringSpan[o]](loan)))
    elif conforms_to(T, TrivialRegisterPassable):
        return rebind_var[T](loan)
    else:
        return rebind_var[T](rebind[Pointer[downcast[T, Copyable], o]](loan)[].copy())


@always_inline
def copyany[T: Movable, o: ImmOrigin](loan: ReadOf[T, o]) -> T:
    """The explicit copy that a program asks for."""
    comptime if nullable[T]:
        var inside = rebind[Optional[ShownOf[ItemOf[T], o]]](loan)
        if not inside:
            return rebind_var[T](Optional[ItemOf[T]](None))
        return rebind_var[T](Optional[ItemOf[T]](copyshown[ItemOf[T], o](inside.value())))
    else:
        return copyshown[T, o](rebind[ShownOf[T, o]](loan))


@always_inline
def sameshown[T: Movable, a: ImmOrigin, b: ImmOrigin](left: ShownOf[T, a], right: ShownOf[T, b]) -> Bool:
    comptime if T == String:
        return rebind[StringSpan[a]](left) == rebind[StringSpan[b]](right)
    elif conforms_to(T, TrivialRegisterPassable) and conforms_to(T, Equatable):
        return rebind[downcast[T, Equatable]](left) == rebind[downcast[T, Equatable]](right)
    elif conforms_to(T, Equatable):
        return (
            rebind[Pointer[downcast[T, Equatable], a]](left)[] == rebind[Pointer[downcast[T, Equatable], b]](right)[]
        )
    else:
        comptime assert False, "a defect of the compiler: no equality for this type"


@always_inline
def sameany[T: Movable, a: ImmOrigin, b: ImmOrigin](left: ReadOf[T, a], right: ReadOf[T, b]) -> Bool:
    """`===` on two values of a parameter type."""
    comptime if nullable[T]:
        var first = rebind[Optional[ShownOf[ItemOf[T], a]]](left)
        var second = rebind[Optional[ShownOf[ItemOf[T], b]]](right)
        if not first or not second:
            return not first and not second
        return sameshown[ItemOf[T], a, b](first.value(), second.value())
    else:
        return sameshown[T, a, b](rebind[ShownOf[T, a]](left), rebind[ShownOf[T, b]](right))
