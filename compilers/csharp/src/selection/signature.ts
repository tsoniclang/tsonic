import type { ClassLayout } from "@core/storage/layout";
import type { Program } from "@program/rows/program";
import type { TypeId, PassingMode } from "@types/rows/type-rows";
import { clrHandle, opaqueValue, platformOwner } from "../layout/class.js";
import type { Layout } from "../layout/layout.js";
import { Transport } from "../tree/binding.js";
import { metadata, transport, outcome } from "./arguments.js";
import { optionalPayload } from "@program/types/type-contents";
import { managedType } from "../layout/shape.js";
import { armTag } from "../layout/union.js";
import { Type } from "../tree/type.js";
import type { ImplicitlyCopyable } from "@platform/core";
import { qualified } from "../layout/platform.js";

export class Name implements ImplicitlyCopyable {
    readonly signature: string;
    readonly spelling: string;
    constructor(signature: string, spelling: string) {
        this.signature = signature;
        this.spelling = spelling;
    }
}

export function constructed(owner: string, args: Name[]): Name | null {
    const parts = owner.split("\u0060");
    const spelling = qualified(parts[0]);
    if (spelling === null) {
        return null;
    }
    if (parts.len() === 1) {
        return args.len() === 0 ? new Name(owner, "global::" + spelling) : null;
    }
    if (parts.len() !== 2 || parts[1] !== `${args.len()}`) {
        return null;
    }
    let native: string[] = [];
    let names: string[] = [];
    for (const arg of args) {
        native.push(arg.signature);
        names.push(arg.spelling);
    }
    return new Name(`${owner}<${native.join(",")}>`, `global::${spelling}<${names.join(", ")}>`);
}

// M0, M1, ... are method parameters only where a type token begins.
// Never substitute within a qualified name or the digits of another index.
export function close(signature: string, args: Name[], owners: Name[]): string {
    let token = "";
    let result = "";
    for (const character of signature) {
        const code = character.code;
        const letter = fromCode(code) ?? "";
        if ("(<,>&):".contains(letter)) {
            result += substitute(token, args, owners) + letter;
            token = "";
        } else {
            token += letter;
        }
    }
    return result + substitute(token, args, owners);
}

function substitute(token: string, args: Name[], owners: Name[]): string {
    for (let i: uint32 = 0; i < owners.len(); i += 1) {
        if (token === `T${i}`) {
            return owners[i].signature;
        }
    }
    for (let i: uint32 = 0; i < args.len(); i += 1) {
        if (token === `M${i}`) {
            return args[i].signature;
        }
    }
    return token;
}

export function clrName(program: Program, layout: Layout, type: TypeId): Name | null {
    const scalar = transport(program, type);
    if (scalar !== null) {
        return new Name(metadata(scalar), scalar.keyword === "global::Tsonic.Runtime.Text" ? "string" : scalar.keyword);
    }
    const row: borrow<ClassLayout | null> = program.classLayout(type);
    if (row === null || (!clrHandle(program, type) && !opaqueValue(program, type) && !platformOwner(program, type))) {
        return null;
    }
    const key = row.form.external;
    if (key === null) {
        return null;
    }
    const owner = layout.shapes.declarations.get(key);
    if (owner === null) {
        return null;
    }
    if (key === "net11.0::System.Array::ClrArray") {
        const part = clrName(program, layout, program.types.argument(type, 0));
        if (part === null) {
            return null;
        }
        return new Name(`Array<${part.signature}>`, part.spelling + "[]");
    }
    const args = containing(program, layout, type);
    return args === null ? null : constructed(owner, args);
}

export function containing(program: Program, layout: Layout, owner: TypeId | null): Name[] | null {
    let args: Name[] = [];
    if (owner === null) {
        return move(args);
    }
    for (let i: uint32 = 0; i < program.types.argumentCount(owner); i += 1) {
        const name = clrName(program, layout, program.types.argument(owner, i));
        if (name === null) {
            return null;
        }
        args.push(name);
    }
    return move(args);
}

export function clrField(program: Program, layout: mut<Layout>, id: TypeId, access: PassingMode): Transport | null {
    const part = optionalPayload(program, id) ?? id;
    if (opaqueValue(program, part)) {
        let result = outcome(program, layout, id, access);
        const native = clrName(program, layout, part);
        if (native !== null && result !== null) {
            result.native = part.same(id) ? native.signature : "System.Nullable\u00601<" + native.signature + ">";
            result.spelling = native.spelling;
        }
        return move(result);
    }
    if (!clrHandle(program, part)) {
        return outcome(program, layout, id, access);
    }
    if (access.mutable() && !part.same(id)) {
        return null;
    }
    const name = clrName(program, layout, part);
    const type = layout.select(program, id);
    if (type === null || name === null) {
        return null;
    }
    const optional = !part.same(id);
    const armIndex: uint32 = optional ? armTag(program, part) : 0;
    let result = new Transport(
        optional && access.read() ? new Type("global::Tsonic.Runtime.UnionLoan") : type,
        managedType(),
        armIndex,
        name.signature,
    );
    result.spelling = name.spelling;
    if (access.mutable()) {
        result.mode = "ref ";
    }
    if (access.read() && !optional) {
        result.mode = "in ";
    }
    return result;
}
