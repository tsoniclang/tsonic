/** [lld]
 * Owns: Inspection of selected native packages for signatures.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { Document } from "./document";
import { Json } from "./json";

export function argumentsOf(j: Json, path: uint32): uint32[] {
    design();
}

export function associated(j: Json, path: uint32, name: string): uint32 {
    design();
}

export function nativePath(doc: Document, path: uint32): string {
    design();
}

export function parameter(j: Json, pair: uint32): uint32 {
    design();
}

export function nameOf(j: Json, pair: uint32, position: uint32, primitive: boolean): string {
    design();
}

export function spelling(name: string): string {
    design();
}

export function scalar(name: string): string {
    design();
}

/** [lld] Resolve runtime types only. The standard library owns String. */
export function runtime(name: string): string {
    design();
}

export function projection(doc: Document, owner: uint32, row: uint32): uint32 {
    design();
}

export function onType(doc: Document, implementation: uint32, item: uint32): boolean {
    design();
}

export function qualifiedTrait(j: Json, trait: uint32, name: string): string {
    design();
}

export class Form {
    dependencies: string[];
    text: string;
    conversion: string;
    bindingOnly: string;
    error: string;
    immediate: string;
    failure: string;
    itemFailure: string;
    origin: string;
    binder: string;
    // Open type parameters carried in this application, including Self.
    typeArguments: string[];
    payload: string;
    waits: boolean;
    copy: boolean;
    callback: string;
    staticBound: boolean;
    sendBound: boolean;
    pointer: boolean;

    constructor(text: owned<string>, conversion: owned<string>) {
        design();
    }
}

export function missing(reason: owned<string>): Form {
    design();
}

export function direct(text: string, copy: boolean): Form {
    design();
}
