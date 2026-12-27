# Units and characters of a text. A unit is a byte, and an offset inside of a character is none.
from tsonic_runtime.text import characterat


def validLabel(text: String) -> Bool:
    return text.byte_length() > 0


def unitLength(text: String) -> UInt32:
    return UInt32(text.byte_length())


def begins(text: String, offset: Int) -> Bool:
    return offset < text.byte_length() and (text.as_bytes()[offset] & 0xC0) != 0x80


def scalarAt(text: String, offset: UInt32) -> Optional[UInt32]:
    if not begins(text, Int(offset)):
        return None
    return characterat(text, Int(offset))


def sliceUnits(text: String, start: UInt32, end: UInt32) -> Optional[String]:
    var count = UInt32(text.byte_length())
    if start > end or end > count:
        return None
    if (start < count and not begins(text, Int(start))) or (end < count and not begins(text, Int(end))):
        return None
    # The compiler supplies byte offsets at UTF-8 character boundaries.
    return String(unsafe_from_utf8=text.as_bytes()[Int(start) : Int(end)])


def equalat(text: String, start: Int, part: String) -> Bool:
    var whole = text.as_bytes()
    var other = part.as_bytes()
    if start + len(other) > len(whole):
        return False
    for i in range(len(other)):
        if whole[start + i] != other[i]:
            return False
    return True


def startsAt(text: String, start: UInt32, expected: String) -> Bool:
    return equalat(text, Int(start), expected)


def findUnits(text: String, part: String, start: UInt32) -> Optional[UInt32]:
    if part.byte_length() == 0:
        return None
    for at in range(Int(start), text.byte_length() - part.byte_length() + 1):
        if equalat(text, at, part):
            return UInt32(at)
    return None


def lastUnits(text: String, part: String) -> Optional[UInt32]:
    if part.byte_length() == 0:
        return None
    for at in range(text.byte_length() - part.byte_length(), -1, -1):
        if equalat(text, at, part):
            return UInt32(at)
    return None
