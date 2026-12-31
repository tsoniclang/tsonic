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
    vectorInput: boolean;
    readonly omitted: uint32;
    readonly spread: uint32 | null;
    text: string[];
    forms: string[];
    outputs: string[];
    constructor(omitted: uint32, spread: uint32 | null) {
        design();
    }

    /** [lld] Take a direct declaring type variable by value as owned, including for a constructor, setter or void method. Take a direct method variable by value as owned when a parameter result can carry it. Preserve in, ref and out. Keep the label of a transferred variable for possible carried origins. */
    add(
        this: mut<Parameters>,
        item: mut<Item>,
        scope: Scope,
        type: Type,
        index: uint32,
        variableResult: boolean,
    ): void {
        design();
    }

    expand(this: mut<Parameters>, item: mut<Item>, sig: Signature, names: Spellings): void {
        design();
    }

    /** [lld] A static factory of a parameterized owner can retain a noncopyable managed owner. Use the same provider positions for result origins and escape facts. Only an empty provider set warrants never. Keep ordinary variable results unchanged. */
    result(item: mut<Item>, type: Type, text: string, providers: Set<uint32> | null): string {
        design();
    }
}

export function requireStaticUse(source: Assembly, method: uint32, name: string): void {
    design();
}

/** [lld] State origins<Result, never> for a constructed generic native owner returned by a static operation on by-value CLR scalars or closed non-generic managed handles. An independent CLR handle copy has no Tsonic payload position. Collect managed owner inputs as possible providers. Exclude callbacks, pointers, generic and by-reference inputs from this factory rule. Preserve the underlying result and its metadata identity for overload selection. */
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

/** [lld] A sole out parameter replaces a void result. Multiple outputs become a product with the method return value last, when present. */
function outputText(text: string, outputs: mut<string[]>): string {
    design();
}
