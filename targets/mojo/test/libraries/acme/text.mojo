"""Texts."""


def repeat(text: StringSpan, times: Int = 2, mark: String = "") raises -> String:
    """Writes a text several times.

    The number of times must not be negative.
    """
    if times < 0:
        raise Error("negative: ", times)
    var result = String()
    for _ in range(times):
        result += text
    return result + mark


def whole[o: ImmOrigin, //](text: StringSpan[o]) -> StringSpan[o]:
    """All of it."""
    return text


def shout(mut text: String):
    """Changes the text."""
    text += "!"


def joined(var parts: List[String]) -> String:
    """Uses up the parts."""
    return String("-").join(parts)
