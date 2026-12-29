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
