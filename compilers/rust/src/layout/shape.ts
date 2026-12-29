import {
    type NumericDomain,
    domainInt8,
    domainInt16,
    domainInt32,
    domainInt64,
    domainInt128,
    domainUInt8,
    domainUInt16,
    domainUInt32,
    domainUInt64,
    domainUInt128,
    domainFloat16,
    domainBFloat16,
    domainFloat32,
    domainFloat64,
} from "@names/declarations/standard";
import {
    kindAbsence,
    kindNever,
    kindUnknown,
    kindRegExp,
    kindMatch,
    type Kind,
    kindPosition,
    kindChar,
    kindBoolean,
    kindString,
    kindError,
    kindVoid,
    kindIndex,
    kindEntry,
} from "@types/domains/domains";
import { Type } from "../tree/type.js";

export function scalarType(kind: Kind): Type | null {
    if (kind.same(kindUnknown)) {
        return new Type("tsonic_runtime::Unknown", null, null, null);
    }
    if (kind.same(kindRegExp)) {
        return new Type("tsonic_runtime::pattern::RegExp", null, null, null);
    }
    if (kind.same(kindMatch)) {
        return new Type("tsonic_runtime::pattern::Match", null, null, null);
    }
    if (kind.same(kindPosition)) {
        return new Type("tsonic_runtime::Position", null, null, null);
    }
    if (kind.same(kindString)) {
        return new Type("tsonic_runtime::Text", null, null, null);
    }
    if (kind.same(kindError)) {
        return new Type("tsonic_runtime::Failure", null, null, null);
    }
    if (kind.same(kindNever)) {
        return new Type("core::convert::Infallible", null, null, null);
    }
    if (kind.same(kindAbsence)) {
        return new Type("Option<core::convert::Infallible>", null, null, null);
    }
    if (kind.same(kindVoid)) {
        return new Type("()", null, null, null);
    }
    if (kind.same(kindChar)) {
        return new Type("char", null, null, null);
    }
    if (kind.same(kindBoolean)) {
        return new Type("bool", null, null, null);
    }
    if (kind.same(kindIndex) || kind.same(kindEntry)) {
        return new Type("u32", null, null, null);
    }
    const domain = kind.domain();
    return domain === null ? null : numericType(domain);
}

export function numericType(domain: NumericDomain): Type | null {
    if (domain.same(domainInt8)) {
        return new Type("i8", null, null, null);
    }
    if (domain.same(domainInt16)) {
        return new Type("i16", null, null, null);
    }
    if (domain.same(domainInt32)) {
        return new Type("i32", null, null, null);
    }
    if (domain.same(domainInt128)) {
        return new Type("i128", null, null, null);
    }
    if (domain.same(domainInt64)) {
        return new Type("i64", null, null, null);
    }
    if (domain.same(domainUInt8)) {
        return new Type("u8", null, null, null);
    }
    if (domain.same(domainUInt16)) {
        return new Type("u16", null, null, null);
    }
    if (domain.same(domainUInt32)) {
        return new Type("u32", null, null, null);
    }
    if (domain.same(domainUInt128)) {
        return new Type("u128", null, null, null);
    }
    if (domain.same(domainUInt64)) {
        return new Type("u64", null, null, null);
    }
    if (domain.same(domainFloat16)) {
        return new Type("tsonic_runtime::F16", null, null, null);
    }
    if (domain.same(domainBFloat16)) {
        return new Type("tsonic_runtime::BF16", null, null, null);
    }
    if (domain.same(domainFloat32)) {
        return new Type("f32", null, null, null);
    }
    if (domain.same(domainFloat64)) {
        return new Type("f64", null, null, null);
    }
    return null;
}

// Integer and Boolean atomic cells have no Rust type parameter. Select the concrete width
// here for both declarations and constructor paths.
export function atomicName(kind: Kind): string | null {
    if (kind.same(kindBoolean)) {
        return "std::sync::atomic::AtomicBool";
    }
    const domain = kind.domain();
    if (domain === null) {
        return null;
    }
    if (domain.same(domainInt8)) {
        return "std::sync::atomic::AtomicI8";
    }
    if (domain.same(domainInt16)) {
        return "std::sync::atomic::AtomicI16";
    }
    if (domain.same(domainInt32)) {
        return "std::sync::atomic::AtomicI32";
    }
    if (domain.same(domainInt64)) {
        return "std::sync::atomic::AtomicI64";
    }
    if (domain.same(domainUInt8)) {
        return "std::sync::atomic::AtomicU8";
    }
    if (domain.same(domainUInt16)) {
        return "std::sync::atomic::AtomicU16";
    }
    if (domain.same(domainUInt32)) {
        return "std::sync::atomic::AtomicU32";
    }
    if (domain.same(domainUInt64)) {
        return "std::sync::atomic::AtomicU64";
    }
    return null;
}
