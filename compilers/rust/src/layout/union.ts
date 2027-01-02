import { optionalPayload } from "@program/types/type-contents";
import { is, type borrow, type owned, Error, type mut, type uint32 } from "@platform/core";
import { PairIndex } from "@base/identity/pair-index";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { concat } from "../platform/format.js";
import type { Definitions } from "@program/targets/definitions";
import type { Program } from "@program/rows/program";
import { kindAbsence, kindCallable, kindRecord, kindUnion } from "@types/domains/domains";
import { Variable, type TypeId } from "@types/rows/type-rows";

// Rust requires every struct parameter to occur in storage. In particular, a
// typed index whose sole field is a number must retain its nominal identity.
// A structural alias uses the identity of its open variables, which may
// have different declarations and coincident actual types.
export function includesSlot(program: Program, type: TypeId, slot: TypeId): boolean {
    if (type.same(slot)) {
        return true;
    }
    if (!program.types.open(type) || is<Variable>(program.types.at(type).shape)) {
        return false;
    }
    const kind = program.types.kind(type);
    if (kind.same(kindCallable)) {
        for (let i: uint32 = 0; i < program.types.parameterCount(type); i += 1) {
            if (includesSlot(program, program.types.parameterType(type, i), slot)) {
                return true;
            }
        }
        return includesSlot(program, program.types.resultType(type), slot);
    }
    const union = kind.same(kindUnion);
    if (!union && !program.types.applied(type)) {
        return false;
    }
    const count = union ? program.types.memberCount(type) : program.types.argumentCount(type);
    for (let i: uint32 = 0; i < count; i += 1) {
        const child = union ? program.types.member(type, i) : program.types.argument(type, i);
        if (includesSlot(program, child, slot)) {
            return true;
        }
    }
    return false;
}

// A borrow of a bare parameter has no storage of its own. A borrowed
// container still needs the layout of its element, as does an owned field.
export function storesSlot(program: Program, type: TypeId, read: boolean, slot: TypeId): boolean {
    if (read && (optionalPayload(program, type) ?? type).same(slot)) {
        return false;
    }
    if (!program.types.kind(type).same(kindRecord)) {
        return includesSlot(program, type, slot);
    }
    for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
        const field = program.types.argument(type, i);
        if (storesSlot(program, field, program.types.fieldAccess(type, i).read(), slot)) {
            return true;
        }
    }
    return false;
}

export function absence(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindAbsence);
}

export function tagged(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindUnion) && optionalPayload(program, type) === null;
}

export function nullable(program: Program, type: TypeId): boolean {
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        if (absence(program, program.types.member(type, i))) {
            return true;
        }
    }
    return false;
}

// Within a canonical union, slots 0 and 1 are its two types. Each remaining slot names a payload.
export class UnionNames {
    private positions: PairIndex;
    private words: List<string>;

    constructor() {
        this.positions = new PairIndex();
        this.words = createList<string>();
    }

    private bind(this: mut<UnionNames>, root: TypeId, slot: uint32, index: uint32): void {
        if (this.positions.insert(root.position, slot, index) !== null) {
            throw new Error("Duplicate Rust union name");
        }
    }

    private put(this: mut<UnionNames>, root: TypeId, slot: uint32, name: owned<string>): void {
        const index = rowCount(this.words);
        this.bind(root, slot, index);
        appendRow(this.words, name);
    }

    define(this: mut<UnionNames>, root: TypeId, name: owned<string>, loan: owned<string>): void {
        this.put(root, 0, name);
        this.put(root, 1, loan);
    }

    add(this: mut<UnionNames>, root: TypeId, arm: TypeId, name: owned<string>): void {
        this.put(root, arm.position + 2, name);
    }

    private index(root: TypeId, slot: uint32): uint32 {
        const index = this.positions.lookup(root.position, slot);
        if (index === null) {
            throw new Error("Missing Rust union name");
        }
        return index;
    }

    alias(this: mut<UnionNames>, root: TypeId, representative: TypeId): void {
        const name = this.index(representative, 0);
        const loan = this.index(representative, 1);
        this.bind(root, 0, name);
        this.bind(root, 1, loan);
    }

    aliasArm(this: mut<UnionNames>, root: TypeId, arm: TypeId, representative: TypeId, member: TypeId): void {
        const index = this.index(representative, member.position + 2);
        this.bind(root, arm.position + 2, index);
    }

    private get(program: Program, union: TypeId, slot: uint32): borrow<string, this> {
        const index = this.index(program.types.withoutAbsence(union), slot);
        return rowAt(this.words, index);
    }

    name(program: Program, union: TypeId, loan: boolean): borrow<string, this> {
        return this.get(program, union, loan ? 1 : 0);
    }

    path(program: Program, union: TypeId, loan: boolean): string {
        return concat("crate::tsonic_types::", this.name(program, union, loan));
    }

    variant(program: Program, union: TypeId, arm: TypeId): borrow<string, this> {
        return this.get(program, union, arm.position + 2);
    }
}

export function readRecord(program: Program, source: Definitions, type: TypeId): boolean {
    if (!program.types.kind(type).same(kindRecord)) {
        return false;
    }
    const shape = source.record(type);
    if (shape === null || rowCount(shape.parameters) === 0) {
        return false;
    }
    for (let i: uint32 = 0; i < program.types.argumentCount(shape.pattern); i += 1) {
        if (!program.types.fieldAccess(shape.pattern, i).read()) {
            return false;
        }
    }
    return true;
}

export function arity(program: Program, source: Definitions, type: TypeId): uint32 {
    if (optionalPayload(program, type) !== null) {
        return 1;
    }
    if (!tagged(program, type) && !program.types.kind(type).same(kindRecord)) {
        return program.types.applied(type) ? program.types.argumentCount(type) : 0;
    }
    const binding = program.types.kind(type).same(kindRecord) ? source.record(type) : source.union(type);
    return binding === null ? 0 : rowCount(binding.parameters);
}

export function argument(program: Program, source: Definitions, type: TypeId, image: TypeId, index: uint32): TypeId {
    if (optionalPayload(program, type) !== null) {
        const payload = optionalPayload(program, image);
        if (payload === null || index !== 0) {
            throw new Error("Missing Rust option payload");
        }
        return payload;
    }
    if (!tagged(program, type) && !program.types.kind(type).same(kindRecord)) {
        return program.types.argument(image, index);
    }
    const binding = program.types.kind(type).same(kindRecord) ? source.record(type) : source.union(type);
    const actual = binding === null ? null : binding.argument(image, index);
    if (actual === null) {
        throw new Error("Missing Rust family argument");
    }
    return actual;
}
