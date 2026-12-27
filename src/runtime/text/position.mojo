# Places in a text.

from .fault import Failure, foreignplace, wrongorder
from .text import characterat


struct Position(ImplicitlyCopyable):
    """A text and an offset in its bytes."""

    var text: String
    var at: Int

    @always_inline
    def __init__(out self, text: String, at: Int):
        self.text = text
        self.at = at


@always_inline
def ownplace(text: String, at: Position, place: StaticString) raises Failure:
    """The position has to belong to an equal text."""
    if text != at.text:
        raise foreignplace(place)


def sameplace(left: Position, right: Position, place: StaticString) raises Failure -> Bool:
    ownplace(left.text, right, place)
    return left.at == right.at


def compareplaces(left: Position, right: Position, place: StaticString) raises Failure -> Int32:
    """-1, 0 or 1."""
    ownplace(left.text, right, place)
    return -1 if left.at < right.at else Int32(left.at > right.at)


def textstart(text: String) -> Position:
    return Position(text, 0)


def textend(text: String) -> Position:
    return Position(text, text.byte_length())


@always_inline
def findfrom(text: String, part: String, start: Int) -> Optional[Position]:
    var at = text.find(part, start)
    if at:
        return Position(text, at.value())
    return None


def partat(text: String, part: String, at: Int) -> Bool:
    """Whether the bytes of `part` are there."""
    var bytes = text.as_bytes()
    var wanted = part.as_bytes()
    if at + len(wanted) > len(bytes):
        return False
    for i in range(len(wanted)):
        # The length test covers the entire candidate starting at this byte.
        if bytes.unsafe_get(at + i) != wanted[i]:
            return False
    return True


def findplace(text: String, part: String) -> Optional[Position]:
    return findfrom(text, part, 0)


def findplacefrom(
    text: String, part: String, start: Position, place: StaticString
) raises Failure -> Optional[Position]:
    ownplace(text, start, place)
    return findfrom(text, part, start.at)


def findlastplace(text: String, part: String) -> Optional[Position]:
    var at = text.byte_length() - part.byte_length()
    while at >= 0:
        if partat(text, part, at):
            return Position(text, at)
        at -= 1
    return None


def partbetween(text: String, start: Int, end: Int) -> String:
    """Both ends are between two characters."""
    # Both offsets are character boundaries of this same text.
    var part = text.as_bytes().unsafe_subspan(offset=start, length=end - start)
    return String(StringSpan(unsafe_from_utf8=part))


def slicefrom(text: String, start: Position, place: StaticString) raises Failure -> String:
    ownplace(text, start, place)
    return partbetween(text, start.at, text.byte_length())


@always_inline
def sliceto(text: String, start: Position, end: Position, place: StaticString) raises Failure -> String:
    ownplace(text, start, place)
    ownplace(text, end, place)
    if end.at < start.at:
        raise wrongorder(place)
    return partbetween(text, start.at, end.at)


@always_inline
def widthat(text: String, at: Int) -> UInt32:
    """The byte width at a character boundary before the end of the text."""
    # The caller has excluded the end position.
    var first = text.as_bytes().unsafe_get(at)
    if first < 0x80:
        return 1
    if first < 0xE0:
        return 2
    return 3 if first < 0xF0 else 4


def offset16(text: String, at: Position, place: StaticString) raises Failure -> UInt32:
    """How many units of UTF-16 are before the position."""
    ownplace(text, at, place)
    var units: UInt32 = 0
    var next: UInt32 = 0
    while Int(next) < at.at:
        var width = widthat(text, Int(next))
        units += UInt32(2) if width == 4 else UInt32(1)
        next += width
    return units


def place16(text: String, offset: UInt32) -> Optional[Position]:
    """The position after so many units of UTF-16, or `None` inside of a character and behind the end."""
    var units: UInt32 = 0
    var next: UInt32 = 0
    while units < offset and Int(next) < text.byte_length():
        var width = widthat(text, Int(next))
        units += UInt32(2) if width == 4 else UInt32(1)
        next += width
    if units != offset:
        return None
    return Position(text, Int(next))


def afterpart(at: Position, part: String) -> Optional[Position]:
    """The position behind `part`, if the text goes on with it here."""
    if not partat(at.text, part, at.at):
        return None
    return Position(at.text, at.at + part.byte_length())


def nextplace(at: Position) -> Optional[Position]:
    if at.at == at.text.byte_length():
        return None
    return Position(at.text, at.at + Int(widthat(at.text, at.at)))


def previousplace(at: Position) -> Optional[Position]:
    if at.at == 0:
        return None
    var before = at.at - 1
    # A nonzero character boundary has a preceding lead byte.
    while at.text.as_bytes().unsafe_get(before) & 0xC0 == 0x80:
        before -= 1
    return Position(at.text, before)


def codeatplace(at: Position) -> Optional[UInt32]:
    if at.at == at.text.byte_length():
        return None
    return characterat(at.text, UInt32(at.at))
