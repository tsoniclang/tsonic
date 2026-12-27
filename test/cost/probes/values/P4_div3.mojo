from std.time import perf_counter_ns
@inline(.always)
def quotient_u(a: Int32, b: Int32) -> Int32:
    var ua = UInt32(-a if a < 0 else a)
    var ub = UInt32(-b if b < 0 else b)
    var q = Int32(ua // ub)
    return -q if (a ^ b) < 0 else q
@inline(.always)
def native(a: Int32, b: Int32) -> Int32: return Int32(mlir_value=__mlir_op.`pop.div`(a._mlir_value, b._mlir_value))
@inline(.always)
def quotient_u64(a: Int64, b: Int64) -> Int64:
    var ua = UInt64(-a if a < 0 else a)
    var ub = UInt64(-b if b < 0 else b)
    var q = Int64(ua // ub)
    return -q if (a ^ b) < 0 else q
@inline(.always)
def native64(a: Int64, b: Int64) -> Int64: return Int64(mlir_value=__mlir_op.`pop.div`(a._mlir_value, b._mlir_value))
def main():
    var N = 200_000_000
    for _ in range(2):
        var s: Int32 = 0; var t = perf_counter_ns()
        for i in range(N): s ^= quotient_u(Int32(i) - 1000, 10)
        print("by 10 unsigned form", Float64(perf_counter_ns() - t) / Float64(N), s); s = 0; t = perf_counter_ns()
        for i in range(N): s ^= native(Int32(i) - 1000, 10)
        print("by 10 instruction", Float64(perf_counter_ns() - t) / Float64(N), s)
        var u: Int64 = 0; t = perf_counter_ns()
        for i in range(N): u ^= quotient_u64(Int64(i) - 1000, (Int64(i) & 15) + 3)
        print("64 unsigned form", Float64(perf_counter_ns() - t) / Float64(N), u); u = 0; t = perf_counter_ns()
        for i in range(N): u ^= native64(Int64(i) - 1000, (Int64(i) & 15) + 3)
        print("64 instruction", Float64(perf_counter_ns() - t) / Float64(N), u)
    print(quotient_u(Int32.min, -1), quotient_u(Int32.min, 1), quotient_u(7, Int32.min), quotient_u64(Int64.min, -1))
