@inline(.always)
def unitCount(text: String) -> UInt32:
    return UInt32(len(text.as_bytes()))


@inline(.always)
def unit(text: String, offset: UInt32) -> UInt32:
    var data = text.as_bytes()
    if Int(offset) == len(data):
        return 128
    var byte = data.unsafe_ptr()[unsafe_offset=Int(offset)]
    if byte < 128:
        return UInt32(byte)
    if byte < 224:
        return 130
    if byte < 240:
        return 131
    return 136


def part(text: String, start: UInt32, end: UInt32) -> String:
    return String(StringSpan(unsafe_from_utf8=text.as_bytes()[Int(start):Int(end)]))


@inline(.always)
def plainEnd(text: String, offset: UInt32) -> UInt32:
    var data = text.as_bytes()
    var i = Int(offset)
    while i < len(data):
        var c = data.unsafe_ptr()[unsafe_offset=i]
        if c < 32 or c > 127 or c == 34 or c == 92:
            break
        i += 1
    return UInt32(i)


@inline(.always)
def same(a: String, first: UInt32, b: String, second: UInt32, length: UInt32) -> Bool:
    return a.as_bytes()[Int(first):Int(first + length)] == b.as_bytes()[Int(second):Int(second + length)]


@inline(.always)
def starts(text: String, offset: UInt32, prefix: String) -> Bool:
    var first = Int(offset)
    var size = len(prefix.as_bytes())
    if size > len(text.as_bytes()) - first:
        return False
    return text.as_bytes()[first:first + size] == prefix.as_bytes()
