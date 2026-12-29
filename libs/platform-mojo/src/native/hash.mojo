from std.ffi import _Global, external_call
from tsonic_runtime.fault import Failure


def _seed() -> Optional[UInt64]:
    var key: UInt64 = 0
    # getentropy fills exactly eight writable bytes or reports failure.
    if external_call["getentropy", Int32](Pointer(to=key), Int(8)) != 0:
        return None
    return key


comptime _Seed = _Global["tsonic.platform.hash.seed", _seed]


def process_seed() raises Failure -> UInt64:
    try:
        var seed = _Seed.get_or_create_ptr()
        if seed[]:
            return seed[].value()
    except error:
        raise Failure(String(error), "")
    raise Failure("Cannot obtain a process hash seed", "")


@always_inline
def unit_word(text: String, offset: UInt32) -> UInt32:
    var bytes = text.as_bytes()
    var start = Int(offset)
    var word: UInt32 = 0
    comptime for i in range(4):
        if start + i < len(bytes):
            word |= UInt32(bytes[start + i]) << UInt32(8 * i)
    return word
