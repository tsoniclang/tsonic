import { Id } from "@base/identity/id";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { rowAt, rowCount, type List } from "@platform/list";
import { is, type mut, type uint32 } from "@platform/core";
import type { Entry } from "@program/rows/boundary";
import { Refusal, siteOf } from "@program/targets/refusal";
import type { Program } from "@program/rows/program";
import { textOfType } from "@program/types/type-text";
import { produces } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { ArrayShape, FunctionShape, ListShape, MapShape, ObjectShape, ResourceShape, type Shape, SliceShape, UnionShape } from "../layout/model/shape.js";
import { concat } from "../platform/format.js";
import { codeExport } from "./diagnostic.js";

// The types that a caller outside builds or reads by itself. An object of a class or a `Shared` is one that the program made, so
// the caller only passes it on.
class Visible {
    private seen: Uint32Vector;
    private open: Uint32Vector;

    constructor(count: uint32) {
        this.seen = zeros(count);
        this.open = new Uint32Vector(0xffff_ffff);
    }

    add(this: mut<Visible>, type: TypeId): void {
        if (this.seen.at(type.position) !== 0) return;
        this.seen.replace(type.position, 1);
        this.open.append(type.position);
    }

    fields(this: mut<Visible>, program: Program, shape: ObjectShape): void {
        for (let i: uint32 = 0; i < shape.fields.count; i += 1) {
            const field = program.field(program.at(shape.fields, i));
            if (!field.restricted) this.add(field.type);
        }
    }

    // The members of a union, the fields of a record and the inputs of a function.
    private several(this: mut<Visible>, program: Program, type: TypeId, shape: Shape): void {
        if (is<ObjectShape>(shape) && shape.form === null) {
            this.fields(program, shape);
        } else if (is<UnionShape>(shape)) {
            for (let position: uint32 = 0; position < shape.count; position += 1) this.add(program.types.alternative(type, position));
        } else if (is<FunctionShape>(shape)) {
            for (let position: uint32 = 0; position < program.types.parameterCount(type); position += 1) {
                this.add(program.types.parameterType(type, position));
            }
            this.add(program.types.resultType(type));
        }
    }

    private parts(this: mut<Visible>, program: Program, type: TypeId, shape: Shape): void {
        if (is<ArrayShape>(shape)) this.add(shape.element);
        else if (is<ListShape>(shape)) this.add(shape.element);
        else if (is<SliceShape>(shape)) this.add(shape.element);
        else if (is<MapShape>(shape)) {
            const value = shape.value;
            if (value !== null) this.add(value);
        } else if (is<ResourceShape>(shape) && produces(program.types.kind(type))) {
            const payload = shape.payload;
            if (payload !== null) this.add(payload);
        } else this.several(program, type, shape);
    }

    // A union with a member that is stored beside its value, or null.
    marked(this: mut<Visible>, program: Program, layout: Layout): TypeId | null {
        for (let next: uint32 = 0; next < this.open.count(); next += 1) {
            const type = new Id<TypeRow>(this.open.at(next));
            if (!layout.shapes.closed(type)) continue;
            if (layout.shapes.tagged(type)) return type;
            this.parts(program, type, layout.shapes.at(type));
        }
        return null;
    }
}

// A class can hide its representation. Its transparent fields must pass
// the same test as an entry before they can be described to a caller.
export function opaque(program: Program, layout: Layout, shape: ObjectShape): boolean {
    if (shape.form === null) return false;
    let visible = new Visible(program.types.count());
    visible.fields(program, shape);
    return visible.marked(program, layout) !== null;
}

// Why code outside cannot call an exported function, or null.
export function checkEntries(program: Program, layout: Layout, entries: List<Entry>): Refusal | null {
    for (let position: uint32 = 0; position < rowCount(entries); position += 1) {
        const instance = program.instance(rowAt(entries, position).instance);
        const signature = instance.signature;
        let visible = new Visible(program.types.count());
        for (let input: uint32 = 0; input < signature.inputs.count; input += 1) {
            visible.add(program.input(program.at(signature.inputs, input)).type);
        }
        visible.add(signature.result);
        const found = visible.marked(program, layout);
        if (found === null) continue;
        const text = concat("Code outside cannot tell the members of ", concat(textOfType(program, found), " apart"));
        return new Refusal(codeExport, text, siteOf(program, instance.origin));
    }
    return null;
}
