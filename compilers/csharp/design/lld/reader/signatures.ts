import { design } from "../design.js";
import { Scope } from "./find";
import { Spellings } from "./packages/identity";
import { Assembly } from "./packages/assemblies";
import { Document } from "./packages/document";
import { Signature, Type } from "./packages/signatures";
import { Item } from "./links";

export function parameter(doc: Document, method: uint32, slot: uint32): uint32 {
    design();
}

export function optional(source: Assembly, method: uint32, count: uint32): uint32 {
    design();
}

export class Parameters {
    lists: boolean;
    objectInput: boolean;
    vectorInput: boolean;
    readonly omitted: uint32;
    readonly spread: uint32 | null;
    text: string[];
    forms: string[];
    outputs: string[];
    constructor(omitted: uint32, spread: uint32 | null) {
        design();
    }

    add(this: mut<Parameters>, item: mut<Item>, scope: Scope, type: Type, index: uint32): void {
        design();
    }

    expand(this: mut<Parameters>, item: mut<Item>, sig: Signature, names: Spellings): void {
        design();
    }

    result(item: mut<Item>, type: Type, text: string): string {
        design();
    }
}

export function requireStaticUse(source: Assembly, method: uint32, name: string): void {
    design();
}

export function methodItem(
    scope: Scope,
    owner: string,
    method: uint32,
    sig: Signature,
    params: owned<Parameters>,
): Item {
    design();
}

export function genericParameters(source: Assembly, method: uint32, count: uint32): string {
    design();
}

export function variadic(source: Assembly, method: uint32, sig: Signature): boolean {
    design();
}

export function fieldItem(scope: Scope, owner: string, row: uint32): Item {
    design();
}

/** [lld] A method of a disposable struct that is not readonly. Its receiver needs a mutable loan. */
export function changesOwner(source: Assembly, method: uint32): boolean {
    design();
}
