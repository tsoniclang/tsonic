// The functions of Mojo's own library that need nothing, for the pinned version, each with the sentence that says so.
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
    return version === pinned && module === "std.memory.unsafe"
        && signature === "def bitcast[src_dtype: DType, src_width: SIMDLength, //, dtype: DType, width: SIMDLength = src_width](val: SIMD[src_dtype, src_width]) -> SIMD[dtype, width]";
}

function rows(): SafeFunction[] {
    return [
        new SafeFunction("std.collections.string.string", "def atol(str_slice: StringSpan, base: Int = Int(10)) -> Int",
            "If the given string cannot be parsed as an integer value or if an incorrect base is provided."),
        new SafeFunction("std.collections.string.string", "def atof(str_slice: StringSpan) -> Float64",
            "If the given string cannot be parsed as an floating-point value, for example in `atof(\"hi\")`."),
        new SafeFunction("std.base64.base64", "def b64decode(str: StringSpan) -> List[UInt8]",
            "If the input length (ignoring whitespace) is not divisible by 4, or the input contains a non-whitespace character outside the base64 alphabet."),
        new SafeFunction("std.base64.base64", "def b16decode(str: StringSpan) -> List[UInt8]",
            "If the input length is odd or any character is outside the base16 alphabet `[0-9A-F]` (per RFC 4648 section 8, which is strictly uppercase)."),
    ];
}

// Whether a call of this function needs no acknowledgement. With another version of Mojo the list says nothing.
export function needsNothing(module: string, signature: string, version: string): boolean {
    if (version !== pinned) return false;
    for (const row of rows()) if (row.module === module && row.signature === signature) return true;
    return false;
}
