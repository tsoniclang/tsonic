from std.time import perf_counter_ns
from std.sys.intrinsics import llvm_intrinsic
@inline(.always)
def quotient(a: Int32, b: Int32) -> Int32:   # toward zero, from the operations of the library only
    var q = a // b
    return q + Int32(Int((q * b != a) & ((a ^ b) < 0)))
@inline(.always)
def quotient_u(a: Int32, b: Int32) -> Int32: # through unsigned magnitudes
    var ua = UInt32(-a if a < 0 else a)
    var ub = UInt32(-b if b < 0 else b)
    var q = Int32(ua // ub)
    return -q if (a ^ b) < 0 else q
@inline(.always)
def native(a: Int32, b: Int32) -> Int32: return Int32(mlir_value=__mlir_op.`pop.div`(a._mlir_value, b._mlir_value))
@export("q_lib")
@inline(.never)
def q_lib(a: Int32, b: Int32) -> Int32: return quotient(a, b)
@export("q_native")
@inline(.never)
def q_native(a: Int32, b: Int32) -> Int32: return native(a, b)
@export("q_u")
@inline(.never)
def q_u(a: Int32, b: Int32) -> Int32: return quotient_u(a, b)
@export("half_lib")
@inline(.never)
def half_lib(a: Int32) -> Int32: return quotient(a, 10)
@export("half_native")
@inline(.never)
def half_native(a: Int32) -> Int32: return native(a, 10)
@export("rem_lib")
@inline(.never)
def rem_lib(a: Int32) -> Int32: return a - quotient(a, 10) * 10
def main():
    print(q_lib(-7, 2), q_native(-7, 2), q_u(-7, 2), q_lib(Int32.min, 3), q_u(Int32.min, 3), rem_lib(-17), half_lib(-19), half_native(-19))
    var N = 200_000_000
    var s: Int32 = 0; var t = perf_counter_ns()
    for i in range(N): s ^= quotient(Int32(i) - 1000, (Int32(i) & 15) + 3)
    print("library form", Float64(perf_counter_ns() - t) / Float64(N), s); s = 0; t = perf_counter_ns()
    for i in range(N): s ^= native(Int32(i) - 1000, (Int32(i) & 15) + 3)
    print("one instruction", Float64(perf_counter_ns() - t) / Float64(N), s); s = 0; t = perf_counter_ns()
    for i in range(N): s ^= quotient_u(Int32(i) - 1000, (Int32(i) & 15) + 3)
    print("unsigned form", Float64(perf_counter_ns() - t) / Float64(N), s); s = 0; t = perf_counter_ns()
    for i in range(N): s ^= quotient(Int32(i) - 1000, 10)
    print("by 10, library form", Float64(perf_counter_ns() - t) / Float64(N), s); s = 0; t = perf_counter_ns()
    for i in range(N): s ^= native(Int32(i) - 1000, 10)
    print("by 10, one instruction", Float64(perf_counter_ns() - t) / Float64(N), s)
