import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { kindAbsence, kindIndex, kindEntry } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { plainType } from "../layout/shape.js";
import { Variable } from "../tree/routine.js";
import type { Type } from "../tree/type.js";
import { Adapter } from "../tree/binding.js";
import type { Supplier } from "./names.js";

export function transport(program: Program, id: TypeId): Type | null {
    const kind = program.types.kind(id);
    if (kind.same(kindAbsence) || kind.same(kindIndex) || kind.same(kindEntry)) return null;
    const type = plainType(kind);
    if (type === null || type.keyword === "Fault" || type.keyword === "BFloat") return null;
    return type.storage() && type.keyword !== "Text" ? null : type;
}

function metadata(type: Type): string {
    const names: string[] = ["void","bool","sbyte","byte","short","ushort","int","uint","long","ulong","global::System.Half","float","double","Text"];
    const clr: string[] = ["Void","Boolean","SByte","Byte","Int16","UInt16","Int32","UInt32","Int64","UInt64","Half","Single","Double","String"];
    for (let i: uint32 = 0; i < names.count; i += 1) if (names[i] === type.keyword) return "System." + clr[i];
    throw new Error("Unclassified native type");
}

export function plainAdapter(program: Program, row: External, id: uint32, link: Supplier): Adapter | null {
    const sig = row.signature;
    if (!link.supported || sig.receiver || !sig.content.owned() || row.application.actuals.count !== 0) return null;
    if (link.signature === null && row.application.owner !== null) return null;
    const result = transport(program, sig.result);
    if (result === null) return null;
    let adapter = new Adapter(id, link.name, result, row.rules.effects.mayFail);
    let types: string[] = [];
    for (let i: uint32 = 0; i < sig.inputs.count; i += 1) {
        const input = program.rows.inputs.at(program.rows.pool.at(sig.inputs, i));
        const field = transport(program, input.type);
        if (field === null || field.keyword === "void" || input.content.mutable()) return null;
        adapter.inputs.add(new Variable(field, input.content.read() ? "in " : "", 0));
        types.add(metadata(field));
    }
    const expected = `0/0(${types.join(",")}):${metadata(result)}`;
    if (link.signature !== null && link.signature !== expected) return null;
    return move(adapter);
}
