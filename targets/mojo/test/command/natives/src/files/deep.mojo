from ..marks import marked


def depth() -> UInt8:
    return UInt8(marked("").count_codepoints())
