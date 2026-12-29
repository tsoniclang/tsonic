# Integers as text against Mojo's own, at every change of the number of digits, and texts that are joined from parts.
from std.sys import exit
from std.math import isfinite
from tsonic_runtime.number_text import textof32, textof64
from tsonic_runtime.text import digits, join, piece, truth

struct Report:
    var checks: Int
    var wrong: Int
    def __init__(out self): self.checks = 0; self.wrong = 0
    def same(mut self, found: String, expected: String):
        self.checks += 1
        if found == expected and found.byte_length() == expected.byte_length(): return
        self.wrong += 1
        if self.wrong < 40: print("wrong:", found, "for", expected)

def check[D: DType](mut r: Report):
    for value in [Scalar[D].min, Scalar[D].min + 1, Scalar[D].max, Scalar[D].max - 1, 0, 1, 7]: r.same(join(digits(value)), String(value))
    var power = Scalar[D](1)
    while power <= Scalar[D].max / 10:
        power *= 10
        for value in [power - 1, power, power + 1, 0 - power, 1 - power, 0 - power - 1]: r.same(join(digits(value)), String(value))

def floats(mut r: Report) raises:
    for row in [("0.1", "0.1"), ("1e-6", "0.000001"), ("1e-7", "1e-7"), ("1.5e-7", "1.5e-7"), ("1e20", "100000000000000000000"), ("1e21", "1e+21"),
            ("1.5e21", "1.5e+21"), ("123456789.125", "123456789.125"), ("-0", "-0"), ("5e-324", "5e-324"), ("12345678901234567890", "12345678901234567000"),
            ("100", "100"), ("0.00125", "0.00125"), ("1.7976931348623157e308", "1.7976931348623157e+308")]:
        r.same(textof64(atof(row[0])), row[1])
    r.same(textof32(0.1), "0.1")
    r.same(textof32(16777216), "16777216")
    r.same(textof64(1.0 / textzero()), "Infinity")
    r.same(textof64(-1.0 / textzero()), "-Infinity")
    r.same(textof64(0.0 / textzero()), "NaN")
    # Random bits there and back.
    var state: UInt64 = 88172645463325252
    for _ in range(100000):
        state ^= state << 13
        state ^= state >> 7
        state ^= state << 17
        var value = Float64(from_bits=state)
        if not isfinite(value): continue
        r.checks += 1
        if atof(textof64(value)) != value: r.wrong += 1

@inline(.never)
def textzero() -> Float64: return 0.0

def main() raises:
    var r = Report()
    check[DType.int8](r); check[DType.int16](r); check[DType.int32](r); check[DType.int64](r)
    check[DType.uint8](r); check[DType.uint16](r); check[DType.uint32](r); check[DType.uint64](r)
    var empty = String("")
    var wide = String("ä€𝄞")
    var long = String("0123456789abcdef") * 1000
    r.same(join(piece(empty)), "")
    r.same(join(piece(empty), piece(empty)), "")
    r.same(join(piece(wide), piece("|"), piece(empty), piece(wide)), "ä€𝄞|ä€𝄞")
    r.same(join(piece(long), digits(Int32(-12)), piece(long)), long + "-12" + long)
    r.same(join(truth(True), piece(" "), truth(False)), "true false")
    # A part of a text that was made for the call only.
    r.same(join(piece(join(piece(wide), digits(UInt8(5)))), piece(String("x") * 100)), "ä€𝄞5" + String("x") * 100)
    # A result can be the part of the next one.
    var text = String("")
    var expected = String("")
    for i in range(300):
        var next = join(piece(text), digits(Int32(i)), piece(","))
        text = next^
        expected += String(i) + ","
    r.same(text, expected)
    floats(r)
    print(r.checks, "checks,", r.wrong, "wrong")
    if r.wrong > 0: exit(1)
