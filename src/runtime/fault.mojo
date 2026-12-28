# The error of every function that can fail, and the failures of the language.

from std.ffi import ErrNo
from std.os import abort
from std.reflection import reflect
from std.sys import exit, stderr


struct Failure(Copyable, Movable):
    """An error with its text and the place in the source where it was made, such as `main.ts:3:9`."""

    var text: String
    var place: StaticString
    # A failure leaving a handler must not be offered again at the entry.
    var offered: Bool
    # Keep the native value, including its trace. Only a provider that has
    # the actual error number can attach it. Never sample ambient errno.
    var cause: Optional[Error]
    var number: Optional[ErrNo]

    def __init__(out self, var text: String, place: StaticString):
        self.text = text^
        self.place = place
        self.offered = False
        self.cause = None
        self.number = None


@no_inline
def makefailure(text: String, place: StaticString) -> Failure:
    """Keep construction of a source error off the successful path of a check."""
    return Failure(text.copy(), place)


def fromnative(var error: Failure, place: StaticString) -> Failure:
    """Keep the original place and the listener's decision across a native call."""
    return error^


def fromnative(error: Error, place: StaticString) -> Failure:
    var result = Failure(String(error), place)
    result.cause = error
    return result^


def fromnative(number: ErrNo, place: StaticString) -> Failure:
    var result = Failure(String(number), place)
    result.number = number
    return result^


def fromnative[T: Movable & Deinitable](var error: T, place: StaticString) -> Failure:
    comptime if conforms_to(T, Writable):
        return Failure(String(error), place)
    else:
        return Failure(String(reflect[T].name()), place)


# The texts are the ones of `Fault` in the shared compiler, and `test/cases/cases.test.mjs` compares them. They are constants, so an error of the language needs no memory.


@no_inline
def divisor(place: StaticString) -> Failure:
    return Failure("Division by zero", place)


@no_inline
def overflow(place: StaticString) -> Failure:
    return Failure("The result does not fit the type", place)


@no_inline
def shiftrange(place: StaticString) -> Failure:
    return Failure("The shift count is out of range", place)


@no_inline
def conversion(place: StaticString) -> Failure:
    return Failure("The value does not fit the type", place)


@no_inline
def bounds(place: StaticString) -> Failure:
    return Failure("The index is out of range", place)


@no_inline
def missingkey(place: StaticString) -> Failure:
    return Failure("The key is not in the map", place)


@no_inline
def foreignplace(place: StaticString) -> Failure:
    return Failure("The position belongs to another text", place)


@no_inline
def wrongorder(place: StaticString) -> Failure:
    return Failure("The end is before the start", place)


@no_inline
def emptyseparator(place: StaticString) -> Failure:
    return Failure("The separator is empty", place)


@no_inline
def reentry(place: StaticString) -> Failure:
    return Failure("The lock is already held", place)


@no_inline
def missinggroup(place: StaticString) -> Failure:
    return Failure("The pattern has no such group", place)


def wrongarm() -> Never:
    """A union has an arm that its type does not have. Nothing of the arm was read."""
    abort("A defect of the compiler: a union without this arm")


def handed[T: AnyType](value: T):
    """An input of such a call that stays with its owner."""
    pass


def noclass[T: AnyType]() raises Failure -> T:
    """The result of a call through an interface that no class of the program has. No value has such a type, so nothing makes this call.
    Like every call through an interface it can fail for Mojo."""
    abort("A defect of the compiler: a value of an interface without a class")


def report(failure: Failure):
    """The end of a program whose error nobody caught."""
    print("Error:", failure.text, file=stderr)
    print("    at", failure.place, file=stderr)
    exit(1)


def unreached() -> Never:
    """On a way that the program cannot take, where Mojo does not see that."""
    abort("a defect of the compiler: a way that the program cannot take")


@always_inline
def checkedscalar(code: UInt32, place: StaticString) raises Failure -> UInt32:
    if code > 0x10ffff or (code >= 0xd800 and code <= 0xdfff):
        raise conversion(place)
    return code
