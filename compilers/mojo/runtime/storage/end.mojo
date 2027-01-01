# The end and the read loan of a value whose type is a parameter.

from std.builtin.rebind import downcast
from std.os import abort

from .fault import Failure
from .place import Failing, Planned, forget

comptime Raised = Movable & Deinitable


trait Ending(Movable):
    """A type whose end depends on its type arguments. `E` is `Never` where no part of it can fail."""

    @staticmethod
    def works() -> Bool:
        ...

    def release[E: Raised](deinit self) raises E:
        ...


def endworks[T: AnyType]() -> Bool:
    """Whether the end of a value has work in the program."""
    comptime if conforms_to(T, Ending):
        return downcast[T, Ending].works()
    else:
        return conforms_to(T, Planned) or conforms_to(T, Failing)


@always_inline
def raised[Source: Raised, //, E: Raised](var error: Source) -> E:
    """The same error as the error type of the caller. An error type of `Never` has no value."""
    comptime if Source == E:
        return rebind_var[E](error^)
    else:
        abort("a defect of the compiler: an end failed that cannot fail")


@always_inline
def end[T: Movable, //, E: Raised = Never](var value: T) raises E:
    comptime if conforms_to(T, Planned):
        value^.release()
    elif conforms_to(T, Failing):
        try:
            value^.release()
        except error:
            raise raised[E](error^)
    elif conforms_to(T, Ending):
        value^.release[E]()
    else:
        _ = rebind_var[downcast[T, Movable & Deinitable]](value^)


@always_inline
def endmaybe[T: Movable, //, E: Raised = Never](var value: Optional[T]) raises E:
    if value:
        end[E](value^._unsafe_take_element())
    else:
        value^.deinit_with(forget[T])


# If one of several ends fails, the others still run, and the last error goes on.
def endlist[T: Movable, //, E: Raised = Never](var values: List[T]) raises E:
    comptime if endworks[T]():
        var pending: Optional[E] = None
        while len(values) > 0:
            var last = values.pop()
            try:
                end[E](last^)
            except error:
                pending = error^
        values^.deinit_with(forget[T])
        if pending:
            raise pending.take()
    else:
        _ = rebind_var[List[downcast[T, Movable & Deinitable]]](values^)


# An extension of the standard library knows its element only as AnyType.
__extension Optional(Ending):
    @staticmethod
    def works() -> Bool:
        return endworks[Self.T]()

    @always_inline
    def release[E: Raised](deinit self) raises E:
        comptime if conforms_to(Self.T, Movable):
            endmaybe[E](self^)
        else:
            abort("a defect of the compiler: an element that cannot move")


__extension List(Ending):
    @staticmethod
    def works() -> Bool:
        return endworks[Self.T]()

    @always_inline
    def release[E: Raised](deinit self) raises E:
        comptime if conforms_to(Self.T, Movable):
            endlist[E](self^)
        else:
            abort("a defect of the compiler: an element that cannot move")


comptime ReadOf[T: Movable, o: ImmOrigin]: Copyable & Deinitable = StringSpan[o] if T == String else (
    downcast[T, Copyable & Deinitable] if conforms_to(T, TrivialRegisterPassable) else Pointer[T, o]
)


@always_inline
def lendany[T: Movable, //, o: ImmOrigin](ref[o] value: T) -> ReadOf[T, o]:
    """The read loan of a value of a parameter type."""
    comptime if T == String:
        return rebind_var[ReadOf[T, o]](rebind[StringSpan[o]](StringSpan(rebind[String](value))))
    elif conforms_to(T, TrivialRegisterPassable):
        return rebind_var[ReadOf[T, o]](rebind[downcast[T, Copyable & Deinitable]](value).copy())
    else:
        return rebind_var[ReadOf[T, o]](Pointer(to=value))


@always_inline
def copyany[T: Movable, o: ImmOrigin](loan: ReadOf[T, o]) -> T:
    """The explicit copy that a program asks for."""
    comptime if T == String:
        return rebind_var[T](String(rebind[StringSpan[o]](loan)))
    elif conforms_to(T, TrivialRegisterPassable):
        return rebind_var[T](loan.copy())
    else:
        return rebind_var[T](rebind[Pointer[downcast[T, Copyable], o]](loan)[].copy())
