import type { ImplicitlyCopyable } from "@platform/core";

// A name that Mojo offers in every module without an import.
class Intrinsic implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
}

// A kind of number as the input of a function of the runtime. It is written behind `DType.`.
class NumberName implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
}

export type { Intrinsic, NumberName };

export const intrinsicAnyType = new Intrinsic("AnyType");
export const intrinsicMovable = new Intrinsic("Movable");
export const intrinsicCopyable = new Intrinsic("Copyable");
export const intrinsicImplicitlyCopyable = new Intrinsic("ImplicitlyCopyable");
export const intrinsicDeinitable = new Intrinsic("Deinitable");
export const intrinsicBool = new Intrinsic("Bool");
export const intrinsicInt8 = new Intrinsic("Int8");
export const intrinsicInt16 = new Intrinsic("Int16");
export const intrinsicInt32 = new Intrinsic("Int32");
export const intrinsicInt64 = new Intrinsic("Int64");
export const intrinsicInt128 = new Intrinsic("Int128");
export const intrinsicUInt8 = new Intrinsic("UInt8");
export const intrinsicUInt16 = new Intrinsic("UInt16");
export const intrinsicUInt32 = new Intrinsic("UInt32");
export const intrinsicUInt64 = new Intrinsic("UInt64");
export const intrinsicUInt128 = new Intrinsic("UInt128");
export const intrinsicError = new Intrinsic("Error");
export const intrinsicFloat16 = new Intrinsic("Float16");
export const intrinsicBFloat16 = new Intrinsic("BFloat16");
export const intrinsicFloat32 = new Intrinsic("Float32");
export const intrinsicFloat64 = new Intrinsic("Float64");
export const intrinsicString = new Intrinsic("String");
// The type of a text that is written in the program.
export const intrinsicStaticString = new Intrinsic("StaticString");
export const intrinsicNever = new Intrinsic("Never");

// Names of Mojo's library that every module has.
export const intrinsicSwap = new Intrinsic("swap");
export const intrinsicOptional = new Intrinsic("Optional");
export const intrinsicTuple = new Intrinsic("Tuple");
export const intrinsicList = new Intrinsic("List");
export const intrinsicArray = new Intrinsic("Array");
export const intrinsicSpan = new Intrinsic("Span");
export const intrinsicUntracked = new Intrinsic("MutUntrackedOrigin");
export const intrinsicReceiver = new Intrinsic("self");
export const intrinsicUntrackedRead = new Intrinsic("ImmUntrackedOrigin");
export const intrinsicTypeOf = new Intrinsic("type_of");
export const intrinsicOriginOf = new Intrinsic("origin_of");
export const intrinsicPointer = new Intrinsic("Pointer");
export const intrinsicNoneType = new Intrinsic("NoneType");
// The struct in which it stands.
export const intrinsicSelf = new Intrinsic("Self");
// An input of a type that Mojo finds itself.
export const intrinsicAny = new Intrinsic("_");
export const intrinsicRange = new Intrinsic("range");
export const intrinsicChr = new Intrinsic("chr");
export const intrinsicLen = new Intrinsic("len");
export const intrinsicInt = new Intrinsic("Int");
export const intrinsicUInt = new Intrinsic("UInt");
export const intrinsicStringSpan = new Intrinsic("StringSpan");
// The wildcards for loans, and the origin of static memory.
export const intrinsicRebind = new Intrinsic("rebind");
export const intrinsicRebindVar = new Intrinsic("rebind_var");
export const intrinsicOrigin = new Intrinsic("Origin");
export const intrinsicChangeOrigin = new Intrinsic("MutOrigin");
export const intrinsicReadOrigin = new Intrinsic("ImmOrigin");
export const intrinsicStaticOrigin = new Intrinsic("ImmStaticOrigin");
export const intrinsicRead = new Intrinsic("ImmUnsafeAnyOrigin");
export const intrinsicChange = new Intrinsic("MutUnsafeAnyOrigin");

export const numberInt8 = new NumberName("int8");
export const numberInt16 = new NumberName("int16");
export const numberInt32 = new NumberName("int32");
export const numberInt64 = new NumberName("int64");
export const numberInt128 = new NumberName("int128");
export const numberUInt8 = new NumberName("uint8");
export const numberUInt16 = new NumberName("uint16");
export const numberUInt32 = new NumberName("uint32");
export const numberUInt64 = new NumberName("uint64");
export const numberUInt128 = new NumberName("uint128");
export const numberFloat16 = new NumberName("float16");
export const numberBFloat16 = new NumberName("bfloat16");
export const numberFloat32 = new NumberName("float32");
export const numberFloat64 = new NumberName("float64");

// Whether a binding with this name hides the one of Mojo.
export function intrinsicName(name: string): boolean {
    return (
        name === "swap" ||
        name === "Writable" ||
        name === "conforms_to" ||
        name === "print" ||
        name === "AnyType" ||
        name === "Bool" ||
        name === "Int8" ||
        name === "Int16" ||
        name === "Int32" ||
        name === "Int64" ||
        name === "Int128" ||
        name === "UInt8" ||
        name === "UInt16" ||
        name === "UInt32" ||
        name === "UInt64" ||
        name === "UInt128" ||
        name === "Float16" ||
        name === "BFloat16" ||
        name === "Float32" ||
        name === "Float64" ||
        name === "String" ||
        name === "StaticString" ||
        name === "Error" ||
        name === "Never" ||
        name === "DType" ||
        name === "Optional" ||
        name === "List" ||
        name === "Array" ||
        name === "Span" ||
        name === "origin_of" ||
        name === "type_of" ||
        name === "Pointer" ||
        name === "NoneType" ||
        name === "rebind" ||
        name === "rebind_var" ||
        name === "range" ||
        name === "chr" ||
        name === "len" ||
        name === "Int" ||
        name === "ImmUnsafeAnyOrigin" ||
        name === "MutUnsafeAnyOrigin" ||
        name === "ImmStaticOrigin" ||
        name === "MutUntrackedOrigin" ||
        name === "ImmUntrackedOrigin" ||
        name === "ImmOrigin" ||
        name === "MutOrigin" ||
        name === "Origin" ||
        name === "Movable" ||
        name === "Copyable" ||
        name === "ImplicitlyCopyable" ||
        name === "Deinitable"
    );
}
