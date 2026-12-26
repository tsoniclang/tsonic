import { type Kind, kindBoolean, kindString, kindError, kindVoid, kindInt8, kindInt16, kindInt32, kindInt64, kindUInt8, kindUInt16,
    kindUInt32, kindUInt64, kindFloat16, kindBFloat16, kindFloat32, kindFloat64, kindIndex } from "@types/domains/domains";
import { Type } from "../tree/type.js";

export function scalarType(kind: Kind): Type | null {
    if (kind.same(kindString)) return new Type("tsonic_runtime::Text");
    if (kind.same(kindError)) return new Type("tsonic_runtime::Failure");
    if (kind.same(kindVoid)) return new Type("()");
    if (kind.same(kindBoolean)) return new Type("bool");
    if (kind.same(kindInt8)) return new Type("i8");
    if (kind.same(kindInt16)) return new Type("i16");
    if (kind.same(kindInt32)) return new Type("i32");
    if (kind.same(kindInt64)) return new Type("i64");
    if (kind.same(kindUInt8)) return new Type("u8");
    if (kind.same(kindUInt16)) return new Type("u16");
    if (kind.same(kindUInt32) || kind.same(kindIndex)) return new Type("u32");
    if (kind.same(kindUInt64)) return new Type("u64");
    if (kind.same(kindFloat16)) return new Type("tsonic_runtime::F16");
    if (kind.same(kindBFloat16)) return new Type("tsonic_runtime::BF16");
    if (kind.same(kindFloat32)) return new Type("f32");
    if (kind.same(kindFloat64)) return new Type("f64");
    return null;
}
