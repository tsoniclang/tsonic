// The fields of every class and record. A type with parameters has those of its declaration, in the parameters of the
// declaration, so a writer asks the same table for Row<string> and for Row<T>.
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Field } from "@core/storage/layout";
import { type borrow, Error, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import type { SharedShape } from "@program/targets/families";
import type { Types } from "@types/formation/formation";
import { kindRecord } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Generics } from "./classes.js";

export class Fields {
    private rows: List<Field>;
    // By row: the type in the parameters of the declaration.
    private types: List<TypeId>;
    // By type: one more than its first row, and how many it has.
    private starts: Uint32Vector;
    private counts: Uint32Vector;

    constructor(program: Program, source: Definitions, generics: Generics) {
        const count = program.types.count();
        this.rows = createList<Field>();
        this.types = createList<TypeId>();
        this.starts = zeros(count);
        this.counts = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            if (!program.types.open(type)) {
                this.closed(program, source, type);
            }
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = new Id<TypeRow>(i);
            if (program.types.open(type)) {
                this.open(program, generics.first(type), type);
            }
        }
    }

    private closed(this: mut<Fields>, program: Program, source: Definitions, type: TypeId): void {
        const fields = program.fieldsOf(type);
        if (fields === null) {
            return;
        }
        const family: borrow<SharedShape | null> = source.record(type);
        this.starts.replace(type.position, rowCount(this.rows) + 1);
        this.counts.replace(type.position, fields.count);
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = program.field(program.at(fields, i));
            const inside = family === null ? field.type : program.types.argument(family.pattern, i);
            appendRow(this.rows, field);
            appendRow(this.types, field.declared ?? inside);
        }
    }

    // The parameters of a record are those around it, and the ones of a class are those of its declaration.
    private open(this: mut<Fields>, program: Program, first: TypeId, type: TypeId): void {
        const from = this.starts.at(first.position);
        if (from === 0 || first.same(type)) {
            return;
        }
        const types: borrow<Types> = program.types;
        const count = this.counts.at(first.position);
        this.starts.replace(type.position, rowCount(this.rows) + 1);
        this.counts.replace(type.position, count);
        for (let i: uint32 = 0; i < count; i += 1) {
            const sample = rowAt(this.rows, from - 1 + i);
            const declared = rowAt(this.types, from - 1 + i);
            const inside = types.kind(type).same(kindRecord) ? types.argument(type, i) : declared;
            appendRow(this.rows, new Field(null, sample.step, sample.name, inside, sample.content));
            appendRow(this.types, declared);
        }
    }

    has(type: TypeId): boolean {
        return this.starts.at(type.position) !== 0;
    }

    // Zero for a type without fields.
    count(type: TypeId): uint32 {
        return this.counts.at(type.position);
    }

    at(type: TypeId, position: uint32): Field {
        return rowAt(this.rows, this.row(type, position));
    }

    // The type of the field inside the struct: V in struct Row[K, V], also for Row<string, int32>.
    declared(type: TypeId, position: uint32): TypeId {
        return rowAt(this.types, this.row(type, position));
    }

    private row(type: TypeId, position: uint32): uint32 {
        const start = this.starts.at(type.position);
        if (start === 0 || position >= this.counts.at(type.position)) {
            throw new Error("A type without this field");
        }
        return start - 1 + position;
    }
}
