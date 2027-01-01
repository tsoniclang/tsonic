# Read one scalar at a known UTF-8 boundary and advance by its width.


def characterat(text: StringSpan, at: Int) -> UInt32:
    """The character whose first byte is there."""
    var bytes = text.as_bytes()
    # Valid UTF-8 supplies every continuation byte after the leading byte.
    var first = UInt32(bytes[at])
    if first < 0x80:
        return first
    var second = UInt32(bytes[at + 1]) & 0x3F
    if first < 0xE0:
        return (first & 0x1F) << 6 | second
    var third = UInt32(bytes[at + 2]) & 0x3F
    if first < 0xF0:
        return (first & 0x0F) << 12 | second << 6 | third
    return (first & 0x07) << 18 | second << 12 | third << 6 | UInt32(bytes[at + 3]) & 0x3F


@always_inline
def characterwidth(code: UInt32) -> UInt32:
    """Its number of bytes."""
    if code < 0x80:
        return 1
    if code < 0x800:
        return 2
    return 3 if code < 0x10000 else 4
