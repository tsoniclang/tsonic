// Independent facts from the pinned standard library. Thread freedom does not waive a precondition.
// Not here: anything about other packages. A package states this in its own rules.
// Design: LLD 06 section 6.

export const pinned = "1.3.0";

export class SafeFunction {
    // The module that defines it, and the signature as `mojo doc` writes it.
    readonly module: string;
    readonly signature: string;
    // The sentence of the documentation.
    readonly sentence: string;

    constructor(module: string, signature: string, sentence: string) {
        this.module = module;
        this.signature = signature;
        this.sentence = sentence;
    }
}

// Only the one-lane projection in §19 meets the documented width constraint here.
export function scalarCast(module: string, signature: string, version: string): boolean {
    return (
        version === pinned &&
        module === "std.memory.unsafe" &&
        signature ===
            "def bitcast[src_dtype: DType, src_width: SIMDLength, //, dtype: DType, width: SIMDLength = src_width](val: SIMD[src_dtype, src_width]) -> SIMD[dtype, width]"
    );
}

// LLD 6 §20. The clobber is local to this call. No address escapes.
export function scalarKeep(module: string, signature: string, version: string): boolean {
    return (
        version === pinned &&
        module === "std.benchmark.compiler" &&
        signature === "def keep[T: AnyType, origin: Origin[mut=origin.mut], //](ref[origin] value: T)"
    );
}

function rows(): SafeFunction[] {
    return [
        new SafeFunction(
            "std.collections.string.string",
            "def atol(str_slice: StringSpan, base: Int = Int(10)) -> Int",
            "If the given string cannot be parsed as an integer value or if an incorrect base is provided.",
        ),
        new SafeFunction(
            "std.collections.string.string",
            "def atof(str_slice: StringSpan) -> Float64",
            'If the given string cannot be parsed as an floating-point value, for example in `atof("hi")`.',
        ),
        new SafeFunction(
            "std.base64.base64",
            "def b64decode(str: StringSpan) -> List[UInt8]",
            "If the input length (ignoring whitespace) is not divisible by 4, or the input contains a non-whitespace character outside the base64 alphabet.",
        ),
        new SafeFunction(
            "std.base64.base64",
            "def b16decode(str: StringSpan) -> List[UInt8]",
            "If the input length is odd or any character is outside the base16 alphabet `[0-9A-F]` (per RFC 4648 section 8, which is strictly uppercase).",
        ),
    ];
}

// Whether a call of this function needs no acknowledgement. With another version of Mojo the list says nothing.
export function needsNothing(module: string, signature: string, version: string): boolean {
    if (scalarKeep(module, signature, version)) {
        return true;
    }
    if (version !== pinned) {
        return false;
    }
    for (const row of rows()) {
        if (row.module === module && row.signature === signature) {
            return true;
        }
    }
    return false;
}

// LLD 6 §6. Mojo 1.3.0, std/math/math.mojo lines 215–1359 and
// 1580–2689. These implementations use local scalar operations,
// compile-time target intrinsics or constant math calls. The vector
// forms below are selected only at width one. A different overload,
// even of a reviewed name, supplies no evidence.
export function independent(module: string, signature: string, version: string): boolean {
    if (scalarKeep(module, signature, version)) {
        return true;
    }
    if (version !== pinned) {
        return false;
    }
    if (module === "std.math.uutils") {
        return unsignedArithmetic(signature);
    }
    if (module !== "std.math.math") {
        return false;
    }
    for (const name of ["sqrt", "rsqrt", "recip"]) {
        if (
            signature ===
            `def ${name}[dtype: DType, width: SIMDLength, //](x: SIMD[dtype, width]) -> SIMD[dtype, width]`
        ) {
            return true;
        }
    }
    const floating = [
        "exp2",
        "exp",
        "log",
        "log2",
        "erf",
        "tanh",
        "acos",
        "asin",
        "atan",
        "cos",
        "sin",
        "tan",
        "acosh",
        "asinh",
        "atanh",
        "cosh",
        "sinh",
        "expm1",
        "log10",
        "log1p",
        "logb",
        "cbrt",
        "erfc",
        "lgamma",
        "gamma",
        "j0",
        "j1",
        "y0",
        "y1",
        "ulp",
    ];
    for (const name of floating) {
        if (
            signature ===
            `def ${name}[dtype: DType, width: SIMDLength, //](x: SIMD[dtype, width]) -> SIMD[dtype, width] where dtype.is_floating_point()`
        ) {
            return true;
        }
    }
    if (
        signature ===
        "def ldexp[dtype: DType, width: SIMDLength, //](x: SIMD[dtype, width], exp: SIMD[.int32, width]) -> SIMD[dtype, width] where dtype.is_floating_point()"
    ) {
        return true;
    }
    if (
        signature ===
        "def copysign[dtype: DType, width: SIMDLength, //](magnitude: SIMD[dtype, width], sign: SIMD[dtype, width]) -> SIMD[dtype, width]"
    ) {
        return true;
    }
    if (
        signature ===
        "def fma[dtype: DType, width: SIMDLength, //](a: SIMD[dtype, width], b: SIMD[dtype, width], c: SIMD[dtype, width]) -> SIMD[dtype, width]"
    ) {
        return true;
    }
    if (
        signature ===
        "def atan2[dtype: DType, width: SIMDLength, //](y: SIMD[dtype, width], x: SIMD[dtype, width]) -> SIMD[dtype, width] where dtype.is_floating_point()"
    ) {
        return true;
    }
    for (const name of ["hypot", "scalb"]) {
        if (
            signature ===
            `def ${name}[dtype: DType, width: SIMDLength, //](arg0: SIMD[dtype, width], arg1: SIMD[dtype, width]) -> SIMD[dtype, width] where dtype.is_floating_point()`
        ) {
            return true;
        }
    }
    if (
        signature ===
        "def remainder[dtype: DType, width: SIMDLength, //](x: SIMD[dtype, width], y: SIMD[dtype, width]) -> SIMD[dtype, width] where dtype.is_floating_point()"
    ) {
        return true;
    }
    if (
        signature ===
        "def clamp[dtype: DType, width: SIMDLength, //](val: SIMD[dtype, width], lower_bound: SIMD[dtype, width], upper_bound: SIMD[dtype, width]) -> SIMD[dtype, width]"
    ) {
        return true;
    }
    return integerArithmetic(signature);
}

function integerArithmetic(signature: string): boolean {
    // math.mojo 1363–1579, 2694–3014 and 3492–3621. Integer
    // arithmetic with local temporaries and constant lookup tables.
    for (const name of ["align_down", "align_up"]) {
        if (
            signature ===
            `def ${name}[dtype: DType, width: SIMDLength, //](value: SIMD[dtype, width], alignment: SIMD[dtype, width]) -> SIMD[dtype, width] where dtype.is_integral()`
        ) {
            return true;
        }
    }
    if (signature === "def mulhi(a: UInt32, b: UInt32) -> UInt32") {
        return true;
    }
    if (signature === "def mulhi(a: Int32, b: Int32) -> Int32") {
        return true;
    }
    if (signature === "def mulhi(a: UInt64, b: UInt64) -> UInt64") {
        return true;
    }
    if (signature === "def mulhi(a: Int64, b: Int64) -> Int64") {
        return true;
    }
    if (signature === "def mulwide(a: UInt32, b: UInt32) -> UInt64") {
        return true;
    }
    if (signature === "def mulwide(a: Int32, b: Int32) -> Int64") {
        return true;
    }
    for (const name of ["gcd", "lcm"]) {
        if (signature === `def ${name}(m: Int, n: Int, /) -> Int`) {
            return true;
        }
    }
    if (signature === "def factorial(n: Int) -> Int") {
        return true;
    }
    if (signature === "def comb(n: Int, k: Int) -> Int") {
        return true;
    }
    if (signature === "def perm(n: Int, k: Int = Int(-1)) -> Int") {
        return true;
    }
    if (
        signature ===
        "def pow[dtype: DType, width: SIMDLength, //](base: SIMD[dtype, width], exp: SIMD[dtype, width], mod: SIMD[dtype, width]) -> SIMD[dtype, width] where dtype.is_integral()"
    ) {
        return true;
    }
    return false;
}

// std/math/uutils.mojo 23–176. Integer division, remainder and
// alignment use only their operands. Their input conditions remain.
function unsignedArithmetic(signature: string): boolean {
    if (signature === "def ufloordiv(a: Int, b: Int) -> Int") {
        return true;
    }
    if (
        signature ===
        "def umod[dtype: DType, width: SIMDLength, //](a: SIMD[dtype, width], b: SIMD[dtype, width]) -> SIMD[dtype, width]"
    ) {
        return true;
    }
    for (const name of ["ualign_up", "ualign_down"]) {
        if (signature === `def ${name}(value: Int, alignment: Int) -> Int`) {
            return true;
        }
    }
    if (signature === "def uceildiv(numerator: Int, denominator: Int) -> Int") {
        return true;
    }
    return false;
}
