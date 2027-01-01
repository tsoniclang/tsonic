import { Id } from "@base/identity/id";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "@platform/list";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import type { Entry } from "@program/rows/boundary";
import { Refusal, siteOf } from "@program/targets/refusal";
import type { Program } from "@program/rows/program";
import { textOfType } from "@program/types/type-text";
import type { Selection } from "@program/targets/publication/select";
import {
    ArgumentPart,
    ArmPart,
    DeliveryPart,
    FieldPart,
    type TypeContents,
    type TypeEdge,
} from "@program/types/type-contents";
import { kindArray, kindList, kindRecord, kindTask, kindUnion, produces } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import {
    ArrayShape,
    FunctionShape,
    ListShape,
    ObjectShape,
    ResourceShape,
    type Shape,
    SliceShape,
    UnionShape,
} from "../layout/model/shape.js";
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
        if (this.seen.at(type.position) !== 0) {
            return;
        }
        this.seen.replace(type.position, 1);
        this.open.append(type.position);
    }

    fields(this: mut<Visible>, program: Program, shape: ObjectShape): void {
        for (let i: uint32 = 0; i < shape.fields.count; i += 1) {
            const field = program.field(program.at(shape.fields, i));
            if (!field.restricted) {
                this.add(field.type);
            }
        }
    }

    // The members of a union, the fields of a record and the inputs of a function.
    private several(this: mut<Visible>, program: Program, type: TypeId, shape: Shape): void {
        if (is<ObjectShape>(shape) && shape.form === null) {
            this.fields(program, shape);
        } else if (is<UnionShape>(shape)) {
            for (let position: uint32 = 0; position < shape.count; position += 1) {
                this.add(program.types.alternative(type, position));
            }
        } else if (is<FunctionShape>(shape)) {
            for (let position: uint32 = 0; position < program.types.parameterCount(type); position += 1) {
                this.add(program.types.parameterType(type, position));
            }
            this.add(program.types.resultType(type));
        }
    }

    private parts(this: mut<Visible>, program: Program, type: TypeId, shape: Shape): void {
        if (is<ArrayShape>(shape)) {
            this.add(shape.element);
        } else if (is<ListShape>(shape)) {
            this.add(shape.element);
        } else if (is<SliceShape>(shape)) {
            this.add(shape.element);
        } else if (is<ResourceShape>(shape) && produces(program.types.kind(type))) {
            const payload = shape.payload;
            if (payload !== null) {
                this.add(payload);
            }
        } else {
            this.several(program, type, shape);
        }
    }

    // A union with a member that is stored beside its value, or null.
    marked(this: mut<Visible>, program: Program, layout: Layout): TypeId | null {
        for (let next: uint32 = 0; next < this.open.count(); next += 1) {
            const type = new Id<TypeRow>(this.open.at(next));
            if (!layout.shapes.closed(type)) {
                continue;
            }
            if (layout.shapes.tagged(type)) {
                return type;
            }
            this.parts(program, type, layout.shapes.at(type));
        }
        return null;
    }
}

// A class can hide its representation. Its transparent fields must pass
// the same test as an entry before they can be described to a caller.
export function opaque(program: Program, layout: Layout, shape: ObjectShape): boolean {
    if (shape.form === null) {
        return false;
    }
    let visible = new Visible(program.types.count());
    visible.fields(program, shape);
    return visible.marked(program, layout) !== null;
}

// An owned input in selected order. Zero is the end of a chain.
class Receiver implements ImplicitlyCopyable {
    readonly entry: uint32;
    readonly parameter: uint32;
    readonly next: uint32;

    constructor(entry: uint32, parameter: uint32, next: uint32) {
        this.entry = entry;
        this.parameter = parameter;
        this.next = next;
    }
}

export class TakeBack {
    readonly entry: uint32;
    readonly parameter: uint32;
    readonly path: List<string>;

    constructor(receiver: Receiver, path: List<string>) {
        this.entry = receiver.entry;
        this.parameter = receiver.parameter;
        let parts = createList<string>();
        for (let i: uint32 = 0; i < rowCount(path); i += 1) {
            appendRow(parts, rowAt(path, i));
        }
        this.path = move(parts);
    }
}

// Name only the parts that a JavaScript caller can take out separately.
function component(program: Program, owner: TypeId, part: TypeEdge): string | null {
    const kind = program.types.kind(owner);
    const path = part.path;
    if (is<DeliveryPart>(path)) {
        return kind.same(kindTask) ? "delivery" : "item";
    }
    if (!part.owned) {
        return null;
    }
    if (is<ArmPart>(path)) {
        return textOfType(program, part.type);
    }
    if (is<ArgumentPart>(path)) {
        if (kind.same(kindList) || kind.same(kindArray)) {
            return "element";
        }
    }
    if (is<FieldPart>(path) && kind.same(kindRecord)) {
        return concat("field:", program.types.fieldName(owner, path.position));
    }
    return null;
}

// Index the exact closed input types once. A receiver for the whole
// object discharges the duty without examining its component paths.
export class Receivers {
    private readonly program: borrow<Program, program>;
    private readonly selection: borrow<Selection, selection>;
    private heads: Uint32Vector;
    private inputs: List<Receiver>;

    constructor(program: Program, selection: Selection) {
        this.program = program;
        this.selection = selection;
        this.heads = zeros(program.types.count());
        this.inputs = createList<Receiver>();
        for (let i = rowCount(selection.facts.entries); i !== 0; i -= 1) {
            const signature = program.instance(rowAt(selection.facts.entries, i - 1).instance).signature;
            for (let j = signature.inputs.count; j !== 0; j -= 1) {
                const input = program.input(program.at(signature.inputs, j - 1));
                if (!input.content.owned()) {
                    continue;
                }
                const key = input.type.position;
                appendRow(this.inputs, new Receiver(i - 1, j - 1, this.heads.at(key)));
                this.heads.replace(key, rowCount(this.inputs));
            }
        }
    }

    private collect(type: TypeId, path: mut<List<string>>, rows: mut<List<TakeBack>>): TypeId | null {
        const contents: borrow<TypeContents> = this.selection.facts.contents;
        if (!this.selection.facts.hasDuty(type)) {
            return null;
        }
        const first = this.heads.at(type.position);
        if (first !== 0) {
            for (let i = first; i !== 0;) {
                const receiver = rowAt(this.inputs, i - 1);
                appendRow(rows, new TakeBack(receiver, path));
                i = receiver.next;
            }
            return null;
        }
        const kind = this.program.types.kind(type);
        if (
            !produces(kind) &&
            !kind.same(kindList) &&
            !kind.same(kindArray) &&
            !kind.same(kindRecord) &&
            !kind.same(kindUnion)
        ) {
            return type;
        }
        for (let at = contents.first(type); at !== 0; at = contents.next(at)) {
            const part = contents.edge(at);
            const name = component(this.program, type, part);
            if (name === null) {
                continue;
            }
            appendRow(path, name);
            const missing = this.collect(part.type, path, rows);
            popRow(path);
            if (missing !== null) {
                return missing;
            }
        }
        return null;
    }

    check(layout: Layout, entry: Entry, rows: mut<List<TakeBack>>): Refusal | null {
        const instance = this.program.instance(entry.instance);
        const signature = instance.signature;
        let visible = new Visible(this.program.types.count());
        for (let input: uint32 = 0; input < signature.inputs.count; input += 1) {
            visible.add(this.program.input(this.program.at(signature.inputs, input)).type);
        }
        visible.add(signature.result);
        const found = visible.marked(this.program, layout);
        if (found !== null) {
            const text = concat(
                "Code outside cannot tell the members of ",
                concat(textOfType(this.program, found), " apart"),
            );
            return new Refusal(codeExport, text, siteOf(this.program, entry.origin));
        }
        if (!signature.content.owned()) {
            return null;
        }
        let path = createList<string>();
        const missing = this.collect(signature.result, path, rows);
        if (missing === null) {
            return null;
        }
        const message = concat("No selected export takes back an owned ", textOfType(this.program, missing));
        return new Refusal(codeExport, message, siteOf(this.program, entry.origin));
    }
}
