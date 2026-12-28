from std.os import abort
from tsonic_runtime.fault import Failure, bounds, conversion, wrongorder
from tsonic_runtime.text import characterat


def unit_length(text: String) -> UInt32:
    if text.byte_length() > 0xffff_ffff:
        abort("text too large")
    return UInt32(text.byte_length())


@always_inline
def _boundary(text: String, at: UInt32) -> Bool:
    return Int(at) == text.byte_length() or (
        Int(at) < text.byte_length() and (text.as_bytes()[Int(at)] & 0xc0) != 0x80
    )


def scalar_at(text: String, offset: UInt32) -> Optional[UInt32]:
    if Int(offset) >= text.byte_length() or not _boundary(text, offset):
        return None
    return characterat(text, Int(offset))


def slice_units(text: String, first: UInt32, last: UInt32) raises Failure -> String:
    if first > last:
        raise wrongorder("")
    if not _boundary(text, first) or not _boundary(text, last):
        raise bounds("")
    # Both ends were checked as scalar boundaries of the same UTF-8 string.
    var bytes = text.as_bytes()[Int(first):Int(last)]
    return String(StringSpan(unsafe_from_utf8=bytes))


def scalar_text(code: UInt32) raises Failure -> String:
    if code > 0x10ffff or (code >= 0xd800 and code <= 0xdfff):
        raise conversion("")
    return chr(Int(code))
