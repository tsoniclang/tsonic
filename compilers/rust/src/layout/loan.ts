import { type uint32, type ImplicitlyCopyable } from "@platform/core";
import { widthOf } from "@types/domains/numbers";
import { type PassingMode, type TypeId, mutablePassing, ownedPassing, readPassing } from "@types/rows/type-rows";
import type { ResultMode } from "@types/rows/origins";
import { absence } from "./union.js";
import type { UnionSupply } from "@program/targets/publication/select";
import type { Program } from "@program/rows/program";
import {
    kindAbsence,
    kindArray,
    kindBoolean,
    kindChar,
    kindNominal,
    kindRecord,
    kindSlice,
    kindUnion,
    numeric,
} from "@types/domains/domains";

/** Only stable, exact whole storage can supply a lasting address for a tagged value. */
export function wholeRead(supply: UnionSupply | null): boolean {
    return (
        supply !== null &&
        supply.whole &&
        !supply.unknown &&
        !supply.copied &&
        !supply.moved &&
        !supply.lent &&
        !supply.narrower
    );
}

// The way a callable value hands over its result.
export function resultPassing(access: ResultMode): PassingMode {
    return access.read() ? readPassing : access.mutable() ? mutablePassing : ownedPassing;
}

// Read-only scalar loans can pass the value. Every mutable loan retains the place.
// The layout refines both rules for loans of slices and for callable values without an environment.
export function pointer(program: Program, type: TypeId, mode: PassingMode): boolean {
    if (program.types.kind(type).same(kindSlice)) {
        return true;
    }
    if (mode.owned()) {
        return false;
    }
    if (mode.mutable()) {
        return true;
    }
    const kind = program.types.storageKind(type);
    return (
        !kind.same(kindUnion) &&
        !kind.same(kindAbsence) &&
        !kind.numeric() &&
        !kind.same(kindChar) &&
        !kind.same(kindBoolean)
    );
}

export function viewAddress(program: Program, type: TypeId): boolean {
    if (!program.types.kind(type).same(kindUnion)) {
        return false;
    }
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const part = program.types.member(type, i);
        if (absence(program, part)) {
            continue;
        }
        if (pointer(program, part, readPassing)) {
            return true;
        }
    }
    return false;
}

// Bound the padded size independently of Rust's choice of field order.
// A field starts on its own alignment. Padding through the greatest
// alignment before the next field bounds every possible ordering.
class Footprint implements ImplicitlyCopyable {
    readonly bytes: uint32;
    readonly alignment: uint32;

    constructor(bytes: uint32, alignment: uint32) {
        this.bytes = bytes;
        this.alignment = alignment;
    }
}

function footprint(program: Program, type: TypeId): Footprint | null {
    const kind = program.types.storageKind(type);
    const domain = numeric(kind);
    if (domain !== null) {
        const size: uint32 = widthOf(domain) >> 3;
        return new Footprint(size, size);
    }
    if (kind.same(kindBoolean)) {
        return new Footprint(1, 1);
    }
    if (kind.same(kindChar)) {
        return new Footprint(4, 4);
    }
    if (kind.same(kindArray)) {
        const length = program.types.size(program.types.extent(type));
        if (length === null || length === 0 || length > 16) {
            return null;
        }
        const item = footprint(program, program.types.argument(type, 0));
        if (item === null || length * item.bytes > 16) {
            return null;
        }
        return new Footprint(item.bytes * length, item.alignment);
    }
    if ((!kind.same(kindNominal) && !kind.same(kindRecord)) || program.packed(type) !== null) {
        return null;
    }
    const row = program.classLayout(type);
    if (row !== null && (row.form.external !== null || row.form.reference)) {
        return null;
    }
    const fields = program.fieldsOf(type);
    if (fields === null || fields.count === 0 || fields.count > 16) {
        return null;
    }
    let total: uint32 = 0;
    let alignment: uint32 = 1;
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = program.field(program.at(fields, i));
        if (!field.content.owned()) {
            return null;
        }
        const part = footprint(program, field.type);
        if (part === null) {
            return null;
        }
        if (part.alignment > alignment) {
            alignment = part.alignment;
        }
        total += part.bytes - part.alignment;
    }
    const bytes = total + alignment * fields.count;
    return bytes > 16 ? null : new Footprint(bytes, alignment);
}

export function smallValue(program: Program, type: TypeId): boolean {
    return footprint(program, type) !== null;
}
