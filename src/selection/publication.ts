import type { Program } from "@program/rows/program";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import { Refusal, siteOf } from "@program/targets/refusal";
import { kindTask, kindArray, kindList, kindUnknown, kindIndex, kindNever, kindBFloat16 } from "@types/domains/domains";
import { Transport } from "../tree/binding.js";
import { Type } from "../tree/type.js";
import { managedType, aggregateType, sequenceType } from "../layout/shape.js";
import { armTag, tagged, absence } from "../layout/union.js";
import type { TypeId } from "@types/rows/type-rows";
import { Publication } from "../tree/publication.js";
import { identifier } from "./names.js";
import { transport } from "./arguments.js";

export function encoded(name: string): string {
    let parts: string[] = [];
    for (const code of name) parts.add(`_${code}`);
    return parts.join("");
}

function published(program: Program, id: TypeId): Transport | null {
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
        const block = sequenceType(program, id);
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
        const block = sequenceType(program, id);
        if (block === null) return null;
        let value = new Transport(block, scalar, 0, name + "[]");
        value.conversion = name === "string" ? "TextArrays" : "Arrays";
        if (kind.same(kindArray)) {
            value.extent = program.types.size(program.types.extent(id));
            if (value.extent === null) return null;
        }
        return value;
    }
    if (!arm.same(id)) return new Transport(aggregateType(program, id), scalar, armTag(program, arm), name + "?");
    return new Transport(scalar, scalar, 0, name);
}

function publication(program: Program, entry: Entry): Publication | Refusal {
    const instance = program.rows.instances.at(entry.instance);
    const at = siteOf(program, instance.origin);
    const sig = instance.signature;
    const module = program.rows.modules.at(entry.root).name;
    const owner = "Module" + encoded(module);
    if (sig.receiver || !sig.content.owned()) {
        return new Refusal("CSHARP_EXPORT", `${module} ${entry.name} has no public name or owned function result.`, at);
    }
    const waits = program.types.kind(sig.result).same(kindTask);
    const result = published(program, waits ? program.types.argument(sig.result, 0) : sig.result);
    if (result === null) return new Refusal("CSHARP_EXPORT", `${module} ${entry.name} result has no public value representation.`, at);
    let row = new Publication(module, entry.name, owner, entry.instance.position, result);
    if (!identifier(entry.name) || entry.name === owner || entry.name.startsWith("Encoded_")) {
        row.native = "Encoded" + encoded(entry.name);
    }
    row.fails = instance.code.facts.fails;
    row.waits = waits;
    for (let i: uint32 = 0; i < sig.inputs.count; i += 1) {
        const input = program.rows.inputs.at(program.rows.pool.at(sig.inputs, i));
        let field = published(program, input.type);
        if (field === null || field.native === "void") {
            return new Refusal("CSHARP_EXPORT", `${module} ${entry.name} input ${i} has no public value representation.`, at);
        }
        if (input.content.mutable()) {
            if (waits) return new Refusal("CSHARP_EXPORT", `${module} ${entry.name} input ${i} cannot retain a CLR ref across a task.`, at);
            field.mode = "ref ";
        }
        if (input.content.read()) field.mode = "in ";
        row.inputs.add(field);
    }
    return move(row);
}

export function publications(program: Program, entries: List<Entry>): Publication[] | Refusal {
    let rows: Publication[] = [];
    for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
        const row = publication(program, rowAt(entries, i));
        if (is<Refusal>(row)) return row;
        rows.add(move(row));
    }
    return move(rows);
}
