import { design } from "../../design.js";
import { Document } from "./document";

export function hex(value: uint32): string {
    design();
}

export function assembly(doc: Document, reference: uint32): string {
    design();
}

export function qualified(doc: Document, table: uint32, row: uint32): string {
    design();
}

export class TypeNames {
    constructor() {
        design();
    }

    add(this: mut<TypeNames>, path: string): void {
        design();
    }

    resolve(request: string): string {
        design();
    }

    expose(this: mut<TypeNames>, space: string, path: string): void {
        design();
    }

    imported(space: string, name: string): string {
        design();
    }

    name(space: string, path: string): string {
        design();
    }
}

export class Spellings {
    constructor(index: TypeNames, space: string) {
        design();
    }
    name(path: string): string {
        design();
    }
}
