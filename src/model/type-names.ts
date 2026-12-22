import { domainFloat32, domainFloat64, domainInt16, domainInt32, domainInt64, domainInt8, domainUInt16, domainUInt32,
    domainUInt64, domainUInt8, kindAbsence, kindApplication, kindAtomic, kindBoolean, kindCallable, kindError,
    kindFin, kindFixedArray, kindGuard, kindInterface, kindMutex, kindNever, kindNominal, kindSelf, kindSequence,
    kindShared, kindStaticValue, kindString, kindTask, kindTypeConstructor, kindUnion, kindVariable, kindVoid,
    kindWeak, kindWildcard, numeric, type Kind, type NumericDomain } from "./type-kinds.js";
import { Error } from "../platform/core.js";

export type NumericKind = "Int8" | "Int16" | "Int32" | "Int64" | "UInt8" | "UInt16" | "UInt32" | "UInt64"
    | "Float32" | "Float64";
export type TypeKind = NumericKind | "Boolean" | "String" | "Never" | "Absence" | "Void" | "FixedArray" | "Fin"
    | "Shared" | "Weak" | "Atomic" | "Mutex" | "Guard" | "Task" | "Sequence" | "Error" | "Self" | "TypeConstructor"
    | "StaticValue" | "Callable" | "Variable" | "Union" | "Nominal" | "Interface" | "Application" | "Wildcard";

export function numericName(domain: NumericDomain): NumericKind {
    if (domain.same(domainInt8)) return "Int8";
    if (domain.same(domainInt16)) return "Int16";
    if (domain.same(domainInt32)) return "Int32";
    if (domain.same(domainInt64)) return "Int64";
    if (domain.same(domainUInt8)) return "UInt8";
    if (domain.same(domainUInt16)) return "UInt16";
    if (domain.same(domainUInt32)) return "UInt32";
    if (domain.same(domainUInt64)) return "UInt64";
    if (domain.same(domainFloat32)) return "Float32";
    if (domain.same(domainFloat64)) return "Float64";
    throw new Error("Missing numeric name");
}

export function typeName(kind: Kind): TypeKind {
    const domain = numeric(kind);
    if (domain !== null) return numericName(domain);
    if (kind.same(kindBoolean)) return "Boolean";
    if (kind.same(kindString)) return "String";
    if (kind.same(kindNever)) return "Never";
    if (kind.same(kindAbsence)) return "Absence";
    if (kind.same(kindVoid)) return "Void";
    if (kind.same(kindFixedArray)) return "FixedArray";
    if (kind.same(kindFin)) return "Fin";
    if (kind.same(kindShared)) return "Shared";
    if (kind.same(kindWeak)) return "Weak";
    if (kind.same(kindAtomic)) return "Atomic";
    if (kind.same(kindMutex)) return "Mutex";
    if (kind.same(kindGuard)) return "Guard";
    if (kind.same(kindTask)) return "Task";
    if (kind.same(kindSequence)) return "Sequence";
    if (kind.same(kindError)) return "Error";
    if (kind.same(kindSelf)) return "Self";
    if (kind.same(kindTypeConstructor)) return "TypeConstructor";
    if (kind.same(kindStaticValue)) return "StaticValue";
    if (kind.same(kindCallable)) return "Callable";
    if (kind.same(kindVariable)) return "Variable";
    if (kind.same(kindUnion)) return "Union";
    if (kind.same(kindNominal)) return "Nominal";
    if (kind.same(kindInterface)) return "Interface";
    if (kind.same(kindApplication)) return "Application";
    if (kind.same(kindWildcard)) return "Wildcard";
    throw new Error("Missing type name");
}
