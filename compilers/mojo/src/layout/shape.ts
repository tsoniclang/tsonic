import {
    domainBFloat16,
    domainFloat16,
    domainFloat32,
    domainFloat64,
    domainInt16,
    domainInt32,
    domainInt64,
    domainInt128,
    domainInt8,
    domainUInt16,
    domainUInt32,
    domainUInt64,
    domainUInt128,
    domainUInt8,
    type NumericDomain,
} from "@names/declarations/standard";
import { Error, is, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import {
    kindAbsence,
    kindBoolean,
    kindChar,
    kindError,
    kindNever,
    kindStaticValue,
    kindString,
    kindUInt32,
    kindVoid,
    numeric,
} from "@types/domains/domains";
import { type TypeId, Variable } from "@types/rows/type-rows";
import { runtimeFailure, type RuntimeName } from "../runtime/catalog.js";
import {
    type Intrinsic,
    intrinsicBool,
    intrinsicBFloat16,
    intrinsicFloat16,
    intrinsicFloat32,
    intrinsicFloat64,
    intrinsicInt16,
    intrinsicInt32,
    intrinsicInt64,
    intrinsicInt128,
    intrinsicInt8,
    intrinsicNever,
    intrinsicNoneType,
    intrinsicString,
    intrinsicUInt16,
    intrinsicUInt32,
    intrinsicUInt64,
    intrinsicUInt128,
    intrinsicUInt8,
    numberBFloat16,
    numberFloat16,
    numberFloat32,
    numberFloat64,
    numberInt16,
    numberInt32,
    numberInt64,
    numberInt128,
    numberInt8,
    type NumberName,
    numberUInt16,
    numberUInt32,
    numberUInt64,
    numberUInt128,
    numberUInt8,
} from "../tree/intrinsic.js";
import { numbers } from "./generic/answers.js";
import { dispatched, scalar, scalarUnion } from "./union.js";

export function nativeCount(program: Program, type: TypeId): uint32 | null {
    if (!program.types.kind(type).same(kindStaticValue)) {
        return null;
    }
    const value = program.types.staticValue(type);
    return !is<string>(value) && value.kind.same(kindUInt32) ? value.bits.word3 : null;
}

export function numberKind(domain: NumericDomain): NumberName {
    if (domain.same(domainInt8)) {
        return numberInt8;
    }
    if (domain.same(domainInt16)) {
        return numberInt16;
    }
    if (domain.same(domainInt32)) {
        return numberInt32;
    }
    if (domain.same(domainInt64)) {
        return numberInt64;
    }
    if (domain.same(domainInt128)) {
        return numberInt128;
    }
    if (domain.same(domainUInt8)) {
        return numberUInt8;
    }
    if (domain.same(domainUInt16)) {
        return numberUInt16;
    }
    if (domain.same(domainUInt32)) {
        return numberUInt32;
    }
    if (domain.same(domainUInt64)) {
        return numberUInt64;
    }
    if (domain.same(domainUInt128)) {
        return numberUInt128;
    }
    if (domain.same(domainFloat16)) {
        return numberFloat16;
    }
    if (domain.same(domainBFloat16)) {
        return numberBFloat16;
    }
    return domain.same(domainFloat32) ? numberFloat32 : numberFloat64;
}

export function numberType(domain: NumericDomain): Intrinsic {
    if (domain.same(domainInt32)) {
        return intrinsicInt32;
    }
    if (domain.same(domainUInt32)) {
        return intrinsicUInt32;
    }
    if (domain.same(domainInt64)) {
        return intrinsicInt64;
    }
    if (domain.same(domainInt128)) {
        return intrinsicInt128;
    }
    if (domain.same(domainUInt64)) {
        return intrinsicUInt64;
    }
    if (domain.same(domainUInt128)) {
        return intrinsicUInt128;
    }
    if (domain.same(domainFloat64)) {
        return intrinsicFloat64;
    }
    if (domain.same(domainFloat16)) {
        return intrinsicFloat16;
    }
    if (domain.same(domainBFloat16)) {
        return intrinsicBFloat16;
    }
    if (domain.same(domainFloat32)) {
        return intrinsicFloat32;
    }
    if (domain.same(domainInt8)) {
        return intrinsicInt8;
    }
    if (domain.same(domainUInt8)) {
        return intrinsicUInt8;
    }
    if (domain.same(domainInt16)) {
        return intrinsicInt16;
    }
    if (domain.same(domainUInt16)) {
        return intrinsicUInt16;
    }
    throw new Error("Unknown number");
}

// The name of a type without parts: one of Mojo or one of the runtime. Null for a type that consists of others.
export function typeName(program: Program, type: TypeId): Intrinsic | RuntimeName | null {
    const kind = program.types.storageKind(type);
    const domain = numeric(kind);
    if (domain !== null) {
        return numberType(domain);
    }
    if (kind.same(kindBoolean)) {
        return intrinsicBool;
    }
    if (kind.same(kindString)) {
        return intrinsicString;
    }
    if (kind.same(kindChar)) {
        return intrinsicUInt32;
    }
    if (kind.same(kindError)) {
        return runtimeFailure;
    }
    if (kind.same(kindNever)) {
        return intrinsicNever;
    }
    return kind.same(kindAbsence) || kind.same(kindVoid) ? intrinsicNoneType : null;
}

// Whether a value of the type can be used again after it was moved. Then the text of the output shows no move.
export function plainType(program: Program, type: TypeId): boolean {
    // A parameter is plain if its declaration admits only numbers. Every other type with one can hold an owner.
    if (program.types.open(type) && !dispatched(program.types.kind(type))) {
        return is<Variable>(program.types.at(type).shape) && numbers(program, type);
    }
    const kind = program.types.storageKind(type);
    return (
        scalar(kind) || dispatched(kind) || kind.same(kindAbsence) || kind.same(kindNever) || scalarUnion(program, type)
    );
}
