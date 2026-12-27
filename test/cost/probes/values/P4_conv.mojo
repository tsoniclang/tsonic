# conversions: float to integer outside the range, integer to float, shifts, remainder, wrapping
def main():
    var big = Float64(3e10); var neg = Float64(-1.5); var nan = Float64(0) / Float64(0)
    print(Int32(big), Int32(neg), Int32(nan), UInt8(Float64(300)))
    var i: Int64 = 9007199254740993
    print(Float64(i), Float32(Int32(16777217)), Int8(Int32(200)), UInt32(Int32(-1)))
    var m = Int32.max; print(m + 1, -Int32.min, Int32(-7) % 2, Int32(-7) >> 1, UInt32(1) << 31)
    print(Float64(5.5) % Float64(-2), Float64(-5.5) % Float64(2), nan == nan, nan != nan, Float64(-0.0) == 0.0)
