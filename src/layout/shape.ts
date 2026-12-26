import { type Kind, kindAbsence, kindError, kindVoid, kindBoolean, kindInt8, kindUInt8, kindInt16, kindUInt16, kindInt32, kindUInt32,
    kindInt64, kindUInt64, kindFloat16, kindBFloat16, kindFloat32, kindFloat64 } from "@types/domains/domains";
import { Type } from "../tree/type.js";

export function plainType(kind: Kind): Type | null {
    if (kind.same(kindAbsence)) return new Type("byte");
    if (kind.same(kindError)) return new Type("Fault");
    if (kind.same(kindVoid)) return new Type("void");
    if (kind.same(kindBoolean)) return new Type("bool");
    if (kind.same(kindInt8)) return new Type("sbyte");
    if (kind.same(kindUInt8)) return new Type("byte");
    if (kind.same(kindInt16)) return new Type("short");
    if (kind.same(kindUInt16)) return new Type("ushort");
    if (kind.same(kindInt32)) return new Type("int");
    if (kind.same(kindUInt32)) return new Type("uint");
    if (kind.same(kindInt64)) return new Type("long");
    if (kind.same(kindUInt64)) return new Type("ulong");
    if (kind.same(kindFloat16)) return new Type("global::System.Half");
    if (kind.same(kindBFloat16)) return new Type("BFloat");
    if (kind.same(kindFloat32)) return new Type("float");
    if (kind.same(kindFloat64)) return new Type("double");
    return null;
}
