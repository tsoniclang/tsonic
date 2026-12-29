@inline(.never)
def floor_div(a: Int32, b: Int32) -> Int32: return a // b
@inline(.never)
def trunc_div(a: Int32, b: Int32) -> Int32:
    var q = a // b
    return q + Int32((q * b != a) & ((a < 0) != (b < 0)))
@inline(.never)
def trunc_div2(a: Int32, b: Int32) -> Int32:
    return Int32(mlir_value=__mlir_op.`pop.div`(a._mlir_value, b._mlir_value)) 
@inline(.never)
def trunc_half(a: Int32) -> Int32: return trunc_div(a, 2)
def main():
    print(floor_div(-7, 2), trunc_div(-7, 2), trunc_div2(-7, 2), trunc_half(-7))
