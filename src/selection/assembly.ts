import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { TypeId, PassingMode } from "@types/rows/type-rows";
import { kindUnknown } from "@types/domains/domains";
import type { Layout } from "../layout/layout.js";
import { clrHandle, managedType } from "../layout/shape.js";
import { tagged, absence, armTag } from "../layout/union.js";
import { Adapter, Transport } from "../tree/binding.js";
import { Type } from "../tree/type.js";
import { type Supplier, qualified } from "./names.js";
import { metadata, transport, outcome } from "./arguments.js";

class Name implements ImplicitlyCopyable {
    readonly signature: string;
    readonly spelling: string;
    constructor(signature: string, spelling: string) {
        this.signature = signature;
        this.spelling = spelling;
    }
}

function clrName(program: Program, layout: Layout, type: TypeId): Name | null {
    if (program.types.kind(type).same(kindUnknown)) return new Name("System.Object", "object");
    const scalar = transport(program, type);
    if (scalar !== null) return new Name(metadata(scalar), scalar.keyword === "Text" ? "string" : scalar.keyword);
    const row = program.rows.classLayout(type);
    if (row === null || !clrHandle(program, type)) return null;
    const key = row.form.external;
    if (key === null) return null;
    const owner = layout.declarations.get(key);
    if (owner === null) return null;
    if (key === "net11.0::System.Array::ClrArray") {
        const part = clrName(program, layout, program.types.argument(type, 0));
        if (part === null) return null;
        return new Name(`Array<${part.signature}>`, part.spelling + "[]");
    }
    const spelling = qualified(owner);
    if (spelling === null || program.types.argumentCount(type) !== 0) return null;
    return new Name(owner, "global::" + spelling);
}

function field(program: Program, layout: mut<Layout>, id: TypeId, access: PassingMode): Transport | null {
    let part = id;
    if (tagged(program, id) && program.types.memberCount(id) === 2) {
        const first = program.types.member(id, 0);
        const second = program.types.member(id, 1);
        if (absence(program, first)) part = second;
        else if (absence(program, second)) part = first;
    }
    if (!clrHandle(program, part) && !program.types.kind(part).same(kindUnknown)) return outcome(program, layout, id, access);
    if (access.mutable()) return null;
    const name = clrName(program, layout, part);
    const type = layout.select(program, id);
    if (type === null || name === null) return null;
    const optional = !part.same(id);
    const tag: uint32 = optional ? armTag(program, part) : 0;
    let result = new Transport(optional && access.read() ? new Type("UnionLoan") : type, managedType(), tag, name.signature);
    result.spelling = name.spelling;
    if (access.read() && !optional) result.mode = "in ";
    return result;
}

// M0, M1, ... are method parameters only where a type token begins.
// Never substitute within a qualified name or the digits of another index.
function close(signature: string, args: Name[]): string {
    let token = "";
    let result = "";
    for (const code of signature) {
        const letter = string.fromCode(code) ?? "";
        if ("(<,>&):".contains(letter)) {
            result += substitute(token, args) + letter;
            token = "";
        } else token += letter;
    }
    return result + substitute(token, args);
}

function substitute(token: string, args: Name[]): string {
    for (let i: uint32 = 0; i < args.count; i += 1) if (token === `M${i}`) return args[i].signature;
    return token;
}

function matches(link: Supplier, args: Name[], types: string[], result: Transport): boolean {
    const signature = link.signature;
    if (signature === null) return false;
    if (link.access.startsWith("array:")) return link.instance && result.type.runner === "";
    if (link.access === "field") return signature === "field:" + result.native;
    const ctor = link.access === "constructor";
    const convention: int32 = (link.instance || ctor ? 32 : 0) + (args.count === 0 ? 0 : 16);
    const prefix = `${convention}/${args.count}(${types.join(",")}):`;
    const closed = close(signature, args);
    if (closed === prefix + (ctor ? "System.Void" : result.native)) return true;
    if (result.type.runner === "") return false;
    return closed === prefix + "System.Threading.Tasks.ValueTask" + result.native.split("System.Threading.Tasks.Task")[1];
}

export function assemblyAdapter(program: Program, layout: mut<Layout>, row: External, id: uint32, link: Supplier): Adapter | null {
    const sig = row.signature;
    if (sig.receiver !== link.instance || !sig.content.owned()) return null;
    const actuals = row.application.actuals;
    let args: Name[] = [];
    let names: string[] = [];
    for (let i: uint32 = 0; i < actuals.count; i += 1) {
        const name = clrName(program, layout, program.rows.pool.at(actuals, i));
        if (name === null) return null;
        names.add(name.spelling);
        args.add(name);
    }
    const result = field(program, layout, sig.result, sig.content);
    if (result === null || result.scalar.keyword === "Foreign" || result.extent !== null) return null;
    const name = names.count === 0 ? link.name : `${link.name}<${names.join(", ")}>`;
    let adapter = new Adapter(id, name, result, row.rules.effects.mayFail);
    adapter.access = link.access === "constructor" ? "method" : link.instance ? "instance:" + link.access : link.access;
    let types: string[] = [];
    for (let i: uint32 = 0; i < sig.inputs.count; i += 1) {
        const input = program.rows.inputs.at(program.rows.pool.at(sig.inputs, i));
        const value = field(program, layout, input.type, input.content);
        if (value === null || value.type.block || value.scalar.keyword === "Foreign") return null;
        if (!link.instance || i !== 0) types.add(value.native);
        else if (value.scalar.keyword !== "Managed") return null;
        adapter.inputs.add(value);
    }
    if (!matches(link, args, types, result)) return null;
    return move(adapter);
}
