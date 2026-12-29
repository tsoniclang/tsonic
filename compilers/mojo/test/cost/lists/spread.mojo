from std.ffi import external_call
from std.memory import unsafe_memcpy
from std.time import perf_counter_ns
from tsonic_program.project.main import copyWords, middle, spread, transfer
from tsonic_runtime.fault import Failure


@no_inline
def native(bytes: List[UInt8]) -> List[UInt8]:
    var result = List[UInt8](unsafe_uninit_length=len(bytes))
    unsafe_memcpy(dest=result.unsafe_ptr(), src=bytes.unsafe_ptr(), count=len(bytes))
    return result^


def measure(bytes: List[UInt8]) raises:
    var reference = UInt.max
    var generated = UInt.max
    for _ in range(15):
        var start = perf_counter_ns()
        var first = native(bytes)
        reference = min(reference, UInt(perf_counter_ns() - start))
        start = perf_counter_ns()
        var second = spread(bytes)
        generated = min(generated, UInt(perf_counter_ns() - start))
        if first != second or len(first) != len(bytes):
            raise Error("wrong spread")
    print(generated, reference)


def check() raises Failure:
    var source: List[UInt8] = [5, 7, 11, 13]
    var part = middle(source, 1, 3)
    var expected: List[UInt8] = [1, 7, 11, 2]
    if part != expected:
        raise Failure("wrong slice", "spread.mojo")
    var moved = transfer(source^)
    var original: List[UInt8] = [5, 7, 11, 13]
    if moved != original:
        raise Failure("wrong move", "spread.mojo")
    var words: List[String] = ["a text that occupies a block of its own", "tail"]
    var saved = copyWords(words)
    words[0] = "replacement"
    if saved[0] != "a text that occupies a block of its own" or saved[1] != "tail":
        raise Failure("wrong text", "spread.mojo")


def main() raises:
    var count = external_call["tsonic_unknown", Int](100_000_000)
    var bytes = List[UInt8](length=count, fill=31)
    bytes[0] = 7
    bytes[count - 1] = 13
    measure(bytes)
    try:
        check()
    except failure:
        raise Error(failure.text)
