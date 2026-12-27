import type { Field, ClassLayout } from "@core/storage/layout";
import { fieldAt, fieldRun } from "../layout/class.js";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { type TypeId, type PassingMode, ownedPassing } from "@types/rows/type-rows";
import { kindUnknown } from "@types/domains/domains";
import type { Layout } from "../layout/layout.js";
import { clrHandle, managedType } from "../layout/shape.js";
import { tagged, absence, armTag } from "../layout/union.js";
import { Adapter, OutputSlot, Transport } from "../tree/binding.js";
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
    const row: borrow<ClassLayout | null> = program.rows.classLayout(type);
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
    const args = containing(program, layout, type);
    return args === null ? null : constructed(owner, args);
}

function containing(program: Program, layout: Layout, owner: TypeId | null): Name[] | null {
    let args: Name[] = [];
    if (owner === null) return move(args);
    for (let i: uint32 = 0; i < program.types.argumentCount(owner); i += 1) {
        const name = clrName(program, layout, program.types.argument(owner, i));
        if (name === null) return null;
        args.add(name);
    }
    return move(args);
}

function constructed(owner: string, args: Name[]): Name | null {
    const parts = owner.split("\u0060");
    const spelling = qualified(parts[0]);
    if (spelling === null) return null;
    if (parts.count === 1) return args.count === 0 ? new Name(owner, "global::" + spelling) : null;
    if (parts.count !== 2 || parts[1] !== `${args.count}`) return null;
    let native: string[] = [];
    let names: string[] = [];
    for (const arg of args) { native.add(arg.signature); names.add(arg.spelling); }
    return new Name(`${owner}<${native.join(",")}>`, `global::${spelling}<${names.join(", ")}>`);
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
    if (access.mutable() && !part.same(id)) return null;
    const name = clrName(program, layout, part);
    const type = layout.select(program, id);
    if (type === null || name === null) return null;
    const optional = !part.same(id);
    const armIndex: uint32 = optional ? armTag(program, part) : 0;
    let result = new Transport(optional && access.read() ? new Type("UnionLoan") : type, managedType(), armIndex, name.signature);
    result.spelling = name.spelling;
    if (access.mutable()) result.mode = "ref ";
    if (access.read() && !optional) result.mode = "in ";
    return result;
}

// M0, M1, ... are method parameters only where a type token begins.
// Never substitute within a qualified name or the digits of another index.
function close(signature: string, args: Name[], owners: Name[]): string {
    let token = "";
    let result = "";
    for (const code of signature) {
        const letter = string.fromCode(code) ?? "";
        if ("(<,>&):".contains(letter)) {
            result += substitute(token, args, owners) + letter;
            token = "";
        } else token += letter;
    }
    return result + substitute(token, args, owners);
}

function substitute(token: string, args: Name[], owners: Name[]): string {
    for (let i: uint32 = 0; i < owners.count; i += 1) if (token === `T${i}`) return owners[i].signature;
    for (let i: uint32 = 0; i < args.count; i += 1) if (token === `M${i}`) return args[i].signature;
    return token;
}

// The selected reader row may omit a suffix of optional parameters.
// Leave that suffix off the C# call so the SDK applies its actual defaults.
function visible(signature: string, omitted: uint32): string {
    if (omitted === 0) return signature;
    const start = signature.find("(");
    const end = signature.find(")");
    if (start === null || end === null) return "";
    let inputs: string[] = [];
    let depth: uint32 = 0;
    let item = "";
    for (const code of signature.slice(start.next() ?? end, end)) {
        if (code === 60) depth += 1;
        if (code === 62) depth -= 1;
        if (code === 44 && depth === 0) { inputs.add(item); item = ""; }
        else item += string.fromCode(code) ?? "";
    }
    inputs.add(item);
    if (omitted > inputs.count) return "";
    return signature.slice(signature.start, start) + "(" + inputs.slice(0, inputs.count - omitted).join(",") + signature.slice(end);
}

function output(program: Program, layout: mut<Layout>, result: TypeId, name: string, position: uint32): OutputSlot | null {
    const fields = fieldRun(program, result);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const member: borrow<Field> = fieldAt(program, result, i);
        if (member.name !== name) continue;
        const value = field(program, layout, member.type, ownedPassing);
        if (value === null || value.type.block || value.type.runner !== "" || value.scalar.keyword === "Foreign") return null;
        return new OutputSlot(value, position, i, name === "returned");
    }
    return null;
}

function tuple(program: Program, layout: mut<Layout>, type: TypeId, link: Supplier, adapter: mut<Adapter>): boolean {
    const count = fieldRun(program, type).count;
    if (count === 0 || count > link.tuple.count) return false;
    for (let i: uint32 = 0; i < count; i += 1) {
        const member = output(program, layout, type, link.tuple[i], i + 1);
        if (member === null) return false;
        adapter.outputs.add(new OutputSlot(member.transport, i + 1, member.member, true));
    }
    return true;
}

function outputs(program: Program, layout: mut<Layout>, result: TypeId, link: Supplier, adapter: mut<Adapter>): boolean {
    const signature = link.signature;
    if (signature === null || link.positions.count !== link.outputs.count) return false;
    const returned = !signature.endsWith("):System.Void");
    const shift: uint32 = link.instance ? 1 : 0;
    if (!returned && link.outputs.count === 1) {
        adapter.outputs.add(new OutputSlot(adapter.result, link.positions[0] + shift, null, false));
        return true;
    }
    if (program.rows.recordLayout(result) === null) return false;
    for (let i: uint32 = 0; i < link.outputs.count; i += 1) {
        const slot = output(program, layout, result, link.outputs[i], link.positions[i] + shift);
        if (slot === null) return false;
        adapter.outputs.add(slot);
    }
    if (returned) {
        const slot = output(program, layout, result, "returned", 0);
        if (slot === null) return false;
        adapter.outputs.add(slot);
    }
    return adapter.outputs.count === fieldRun(program, result).count;
}

function outputType(link: Supplier, adapter: Adapter, types: mut<string[]>): string {
    if (link.tuple.count > 0) {
        let fields: string[] = [];
        for (const member of adapter.outputs) fields.add(member.transport.native);
        return "System.ValueTuple\u0060" + `${fields.count}<${fields.join(",")}>`;
    }
    if (adapter.outputs.count === 0) return adapter.result.native;
    const shift: uint32 = link.instance ? 1 : 0;
    for (const slot of adapter.outputs) {
        if (slot.returned) return slot.transport.native;
        types.insert(slot.position - shift, "&" + slot.transport.native);
    }
    return "System.Void";
}

function matches(link: Supplier, args: Name[], owners: Name[], types: mut<string[]>, adapter: Adapter): boolean {
    const result = adapter.result;
    const expected = outputType(link, adapter, types);
    const signature = link.signature;
    if (signature === null) return false;
    if (link.access.startsWith("array:")) return link.instance && result.type.runner === "";
    if (link.access === "field") return close(signature, args, owners) === "field:" + result.native;
    const ctor = link.access === "constructor";
    const convention: int32 = (link.instance || ctor ? 32 : 0) + (args.count === 0 ? 0 : 16);
    const prefix = `${convention}/${args.count}(${types.join(",")}):`;
    const closed = close(visible(signature, link.omitted), args, owners);
    if (closed === prefix + (ctor ? "System.Void" : expected)) return true;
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
    let result = field(program, layout, sig.result, sig.content);
    if ((link.outputs.count !== 0 || link.tuple.count > 0) && program.rows.recordLayout(sig.result) !== null) {
        const product = layout.select(program, sig.result);
        if (product === null) return null;
        result = new Transport(product, product, 0, product.keyword);
    }
    if (result === null || result.scalar.keyword === "Foreign" || result.extent !== null) return null;
    const owners = containing(program, layout, row.application.owner);
    if (owners === null) return null;
    const owner = constructed(link.owner, owners);
    if (owner === null && !link.instance) return null;
    const method = names.count === 0 ? link.name : `${link.name}<${names.join(", ")}>`;
    let name = method;
    if (owner !== null && !link.instance) name = link.access === "constructor" ? "new " + owner.spelling : owner.spelling + "." + method;
    let adapter = new Adapter(id, name, result, row.rules.effects.mayFail);
    adapter.exclusive = link.exclusive;
    adapter.access = link.access === "constructor" ? "method" : link.instance ? "instance:" + link.access : link.access;
    let types: string[] = [];
    for (let i: uint32 = 0; i < sig.inputs.count; i += 1) {
        const input = program.rows.inputs.at(program.rows.pool.at(sig.inputs, i));
        const value = field(program, layout, input.type, input.content);
        if (value === null || value.type.block || value.scalar.keyword === "Foreign") return null;
        if (value.mode === "ref " && value.scalar.keyword === "Managed" && !(link.exclusive && i === 0)) return null;
        if (!link.instance || i !== 0) types.add(value.native);
        else if (value.scalar.keyword !== "Managed") return null;
        adapter.inputs.add(value);
    }
    if (link.exclusive && (adapter.inputs.count === 0 || adapter.inputs[0].mode !== "ref ")) return null;
    if (link.tuple.count > 0 && !tuple(program, layout, sig.result, link, adapter)) return null;
    if (link.outputs.count !== 0 && !outputs(program, layout, sig.result, link, adapter)) return null;
    if (!matches(link, args, owners, types, adapter)) return null;
    return move(adapter);
}
