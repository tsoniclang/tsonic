import { optionalPayload } from "@program/types/type-contents";
import { Error, type mut, type uint32 } from "@platform/core";
import { PairIndex } from "@base/identity/pair-index";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { concat } from "../platform/format.js";
import type { Definitions } from "@program/targets/definitions";
import type { Program } from "@program/rows/program";
import { kindAbsence, kindUnion } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";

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

    private put(this: mut<UnionNames>, root: TypeId, slot: uint32, name: string): void {
        if (this.positions.insert(root.position, slot, rowCount(this.words)) !== null) {
            throw new Error("Duplicate Rust union name");
        }
        appendRow(this.words, name);
    }

    define(this: mut<UnionNames>, root: TypeId, name: string, loan: string): void {
        this.put(root, 0, name);
        this.put(root, 1, loan);
    }

    add(this: mut<UnionNames>, root: TypeId, arm: TypeId, name: string): void {
        this.put(root, arm.position + 2, name);
    }

    private get(program: Program, union: TypeId, slot: uint32): string {
        const index = this.positions.lookup(program.types.withoutAbsence(union).position, slot);
        if (index === null) {
            throw new Error("Missing Rust union name");
        }
        return rowAt(this.words, index);
    }

    name(program: Program, union: TypeId, loan: boolean): string {
        return this.get(program, union, loan ? 1 : 0);
    }

    path(program: Program, union: TypeId, loan: boolean): string {
        return concat("crate::tsonic_types::", this.name(program, union, loan));
    }

    variant(program: Program, union: TypeId, arm: TypeId): string {
        return this.get(program, union, arm.position + 2);
    }
}

export function arity(program: Program, source: Definitions, type: TypeId): uint32 {
    if (optionalPayload(program, type) !== null) {
        return 1;
    }
    if (!tagged(program, type)) {
        return program.types.applied(type) ? program.types.argumentCount(type) : 0;
    }
    const binding = source.union(type);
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
    if (!tagged(program, type)) {
        return program.types.argument(image, index);
    }
    const binding = source.union(type);
    const actual = binding === null ? null : binding.argument(image, index);
    if (actual === null) {
        throw new Error("Missing Rust enum argument");
    }
    return actual;
}
