import { hostInput } from "./delegate.js";
import type { Shapes } from "../layout/size.js";
import type { Field } from "@core/storage/layout";
import type { Cleanup } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import { Refusal, siteOf } from "@program/targets/refusal";
import { kindString, kindTask, kindArray, kindList, kindUnknown, kindIndex, kindNever, kindBFloat16 } from "@types/domains/domains";
import { Transport } from "../tree/binding.js";
import { Type } from "../tree/type.js";
import { managedType, aggregateType, sequenceType } from "../layout/shape.js";
import { armTag, tagged, absence } from "../layout/union.js";
import type { TypeId } from "@types/rows/type-rows";
import { Publication, Projection } from "../tree/publication.js";
import { ownStruct, fieldAt, fieldRun } from "../layout/class.js";
import { identifier } from "./names.js";
import { transport } from "./arguments.js";

export function encoded(name: string): string {
    let parts: string[] = [];
    for (const code of name) parts.add(`_${code}`);
    return parts.join("");
}

function simple(shapes: Shapes, id: TypeId): Transport | null {
    const program: borrow<Program> = shapes.program;
    const kind = program.types.kind(id);
    if (kind.same(kindIndex)) {
        const type = new Type("uint");
        let value = new Transport(type, type, 0, "uint");
        value.extent = program.types.size(program.types.extent(id));
        if (value.extent === null) return null;
        return value;
    }
    if (kind.same(kindBFloat16)) {
        const type = new Type("BFloat");
        return new Transport(type, type, 0, "float");
    }
    if (kind.same(kindUnknown)) {
        const value = managedType();
        let box = new Transport(value, value, 0, "object?");
        box.spelling = "object?";
        return box;
    }
    const array = kind.same(kindArray) || kind.same(kindList);
    let arm = id;
    if (array) arm = program.types.argument(id, 0);
    if (tagged(program, id) && program.types.memberCount(id) === 2) {
        const first = program.types.member(id, 0);
        const second = program.types.member(id, 1);
        if (absence(program, first)) arm = second;
        else if (absence(program, second)) arm = first;
    }
    if (array && program.types.kind(arm).same(kindNever)) {
        const block = sequenceType(shapes, id);
        if (block === null) return null;
        let empty = new Transport(block, new Type("byte"), 0, "byte[]");
        empty.conversion = "Arrays";
        empty.extent = 0;
        return empty;
    }
    const scalar = transport(program, arm);
    if (scalar === null) return null;
    const name = scalar.keyword === "Text" ? "string" : scalar.keyword;
    if (array) {
        const block = sequenceType(shapes, id);
        if (block === null) return null;
        let value = new Transport(block, scalar, 0, name + "[]");
        value.conversion = name === "string" ? "TextArrays" : "Arrays";
        if (kind.same(kindArray)) {
            value.extent = program.types.size(program.types.extent(id));
            if (value.extent === null) return null;
        }
        return value;
    }
    if (!arm.same(id)) return new Transport(aggregateType(shapes, id), scalar, armTag(program, arm), name + "?");
    return new Transport(scalar, scalar, 0, name);
}

function publication(shapes: Shapes, entry: Entry): Publication | Refusal {
    const program: borrow<Program> = shapes.program;
    const instance = program.rows.instances.at(entry.instance);
    const at = siteOf(program, instance.origin);
    const sig = instance.signature;
    const module = program.rows.modules.at(entry.root).name;
    const owner = "Module" + encoded(module);
    const textLoan = sig.content.read() && program.types.kind(sig.result).same(kindString);
    if (sig.receiver || !sig.content.owned() && !textLoan) {
        return new Refusal("CSHARP_EXPORT", `${module} ${entry.name} has no public name or owned function result.`, at);
    }
    const waits = program.types.kind(sig.result).same(kindTask);
    let forms = new Forms();
    const result = forms.select(shapes, waits ? program.types.argument(sig.result, 0) : sig.result);
    if (result === null) return new Refusal("CSHARP_EXPORT", `${module} ${entry.name} result has no public value representation.`, at);
    let row = new Publication(module, entry.name, owner, entry.instance.position, result);
    if (!identifier(entry.name) || entry.name === owner || entry.name.startsWith("Encoded_")) {
        row.native = "Encoded" + encoded(entry.name);
    }
    row.textLoan = textLoan;
    row.fails = instance.code.facts.fails;
    row.waits = waits;
    for (let i: uint32 = 0; i < sig.inputs.count; i += 1) {
        const input = program.rows.inputs.at(program.rows.pool.at(sig.inputs, i));
        let field = hostInput(program, input.type, input.content) ?? forms.select(shapes, input.type);
        if (field === null || field.native === "void" || field.exportOnly) {
            return new Refusal("CSHARP_EXPORT", `${module} ${entry.name} input ${i} has no public value representation.`, at);
        }
        if (input.content.mutable()) {
            if (waits) return new Refusal("CSHARP_EXPORT", `${module} ${entry.name} input ${i} cannot retain a CLR ref across a task.`, at);
            field.mode = "ref ";
        }
        if (input.content.read() && field.callback === null) field.mode = "in ";
        row.inputs.add(field);
    }
    row.shapes = replace(forms.rows, []);
    return move(row);
}

export function publications(shapes: Shapes, entries: List<Entry>): Publication[] | Refusal {
    let rows: Publication[] = [];
    for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
        const row = publication(shapes, rowAt(entries, i));
        if (is<Refusal>(row)) return row;
        rows.add(move(row));
    }
    return move(rows);
}

// A projection is a value copy. Identity, hooks and loans cannot be
// reconstructed by assigning fields of a generated CLR record.
class Forms {
    rows: Projection[];
    active: Set<uint32>;
    constructor() {
        this.rows = [];
        this.active = new Set<uint32>();
    }

    select(this: mut<Forms>, shapes: Shapes, id: TypeId): Transport | null {
        const program: borrow<Program> = shapes.program;
        const scalar = simple(shapes, id);
        if (scalar !== null) return scalar;
        const name = `Projection${id.position}`;
        for (const row of this.rows) if (row.slot.conversion === name) return row.slot;
        if (!this.active.add(id.position)) return null;
        const kind = program.types.kind(id);
        const array = kind.same(kindArray) || kind.same(kindList);
        if (!array && !tagged(program, id) && !ownStruct(program, id)) return null;
        const type = array ? sequenceType(shapes, id) : aggregateType(shapes, id);
        if (type === null || type.indirect || type.separate) return null;
        let slot = new Transport(type, type, 0, `Record${id.position}`);
        slot.conversion = name;
        if (array) {
            const child = this.select(shapes, program.types.argument(id, 0));
            if (child === null || child.native === "void") return null;
            slot.native = child.native + "[]";
            slot.exportOnly = child.exportOnly;
            if (kind.same(kindArray)) {
                slot.extent = program.types.size(program.types.extent(id));
                if (slot.extent === null) return null;
            }
            let shape = new Projection(slot);
            shape.fields.add(child);
            this.rows.add(move(shape));
        } else if (type.union) {
            slot.native = "object?";
            if (!this.variant(shapes, id, slot)) return null;
            slot = this.rows[this.rows.count - 1].slot;
        } else {
            if (!this.record(shapes, id, slot)) return null;
            slot = this.rows[this.rows.count - 1].slot;
        }
        this.active.remove(id.position);
        return slot;
    }

    private variant(this: mut<Forms>, shapes: Shapes, id: TypeId, slot: Transport): boolean {
        const program: borrow<Program> = shapes.program;
        let shape = new Projection(slot);
        let names = new Set<string>();
        for (let i: uint32 = 0; i < program.types.memberCount(id); i += 1) {
            const arm = program.types.member(id, i);
            if (absence(program, arm)) {
                shape.absent = true;
                continue;
            }
            const field = this.select(shapes, arm);
            if (field === null || field.native === "void" || field.native.endsWith("?") || !names.add(field.native)) return false;
            if (field.exportOnly) shape.slot.exportOnly = true;
            shape.tags.add(armTag(program, arm));
            shape.fields.add(field);
        }
        this.rows.add(move(shape));
        return true;
    }

    private record(this: mut<Forms>, shapes: Shapes, id: TypeId, slot: Transport): boolean {
        const program: borrow<Program> = shapes.program;
        const cleanup: borrow<Cleanup | null> = program.rows.cleanup(id);
        if (cleanup !== null && cleanup.hook !== null) return false;
        let shape = new Projection(slot);
        let slotCopy = slot;
        const count = fieldRun(program, id).count;
        for (let i: uint32 = 0; i < count; i += 1) {
            const field: borrow<Field> = fieldAt(program, id, i);
            if (field.content.mutable()) return false;
            const child = this.select(shapes, field.type);
            if (child === null || child.native === "void") return false;
            let part = child;
            if (field.content.read()) {
                if (part.type.storage() || part.type.union || part.conversion.startsWith("Projection")) return false;
                part.mode = "loan";
                slotCopy.exportOnly = true;
            }
            if (part.exportOnly) slotCopy.exportOnly = true;
            const name = !identifier(field.name) || field.name === slot.native || field.name.startsWith("Encoded_") ?
                "Encoded" + encoded(field.name) : field.name;
            shape.names.add(name);
            shape.fields.add(part);
        }
        shape.slot = slotCopy;
        this.rows.add(move(shape));
        return true;
    }
}
