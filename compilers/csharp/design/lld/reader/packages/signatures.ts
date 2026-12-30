import { design } from "../../design.js";
import { Cursor } from "./bytes";
import { Document } from "./document";

export class Type {
    name: string;
    args: Type[];
    reference: boolean;
    value: boolean;
    definition: uint32;
    /** [lld] Keep the metadata distinction between a declaring type variable (VAR), a method variable (MVAR) and a concrete type, independently of the projected name. */
    variable: string;
    parameter(): boolean {
        design();
    }
    constructor(name: string) {
        design();
    }

    native(): string {
        design();
    }
}

export function named(doc: Document, id: uint32): string {
    design();
}

export function decode(doc: Document, cursor: mut<Cursor>, depth: uint32): Type {
    design();
}

function readResult(doc: Document, cursor: mut<Cursor>): boolean {
    design();
}

export class Signature {
    readonly convention: uint32;
    readonly generic: uint32;
    readonly result: Type;
    readonly readResult: boolean;
    inputs: Type[];
    native(): string {
        design();
    }

    constructor(doc: Document, method: uint32) {
        design();
    }
}

export function fieldType(doc: Document, row: uint32): Type {
    design();
}
