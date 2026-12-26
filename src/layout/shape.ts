import { kindAbsence, kindNever, kindUnknown, kindRegExp, kindMatch, type Kind, kindPosition, kindBoolean, kindString, kindError, kindVoid, kindInt8, kindInt16, kindInt32, kindInt64, kindUInt8, kindUInt16,
    kindUInt32, kindUInt64, kindFloat16, kindBFloat16, kindFloat32, kindFloat64, kindIndex, kindEntry } from "@types/domains/domains";
import { Type } from "../tree/type.js";

export function scalarType(kind: Kind): Type | null {
    if (kind.same(kindUnknown)) return new Type("tsonic_runtime::Unknown", null, null, null);
    if (kind.same(kindRegExp)) return new Type("tsonic_runtime::pattern::RegExp", null, null, null);
    if (kind.same(kindMatch)) return new Type("tsonic_runtime::pattern::Match", null, null, null);
    if (kind.same(kindPosition)) return new Type("tsonic_runtime::Position", null, null, null);
    if (kind.same(kindString)) return new Type("tsonic_runtime::Text", null, null, null);
    if (kind.same(kindError)) return new Type("tsonic_runtime::Failure", null, null, null);
    if (kind.same(kindNever)) return new Type("core::convert::Infallible", null, null, null);
    if (kind.same(kindAbsence)) return new Type("Option<core::convert::Infallible>", null, null, null);
    if (kind.same(kindVoid)) return new Type("()", null, null, null);
    if (kind.same(kindBoolean)) return new Type("bool", null, null, null);
    if (kind.same(kindInt8)) return new Type("i8", null, null, null);
    if (kind.same(kindInt16)) return new Type("i16", null, null, null);
    if (kind.same(kindInt32)) return new Type("i32", null, null, null);
    if (kind.same(kindInt64)) return new Type("i64", null, null, null);
    if (kind.same(kindUInt8)) return new Type("u8", null, null, null);
    if (kind.same(kindUInt16)) return new Type("u16", null, null, null);
    if (kind.same(kindUInt32) || kind.same(kindIndex) || kind.same(kindEntry)) return new Type("u32", null, null, null);
    if (kind.same(kindUInt64)) return new Type("u64", null, null, null);
    if (kind.same(kindFloat16)) return new Type("tsonic_runtime::F16", null, null, null);
    if (kind.same(kindBFloat16)) return new Type("tsonic_runtime::BF16", null, null, null);
    if (kind.same(kindFloat32)) return new Type("f32", null, null, null);
    if (kind.same(kindFloat64)) return new Type("f64", null, null, null);
    return null;
}
