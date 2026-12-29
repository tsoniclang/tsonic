import { design } from "../../design.js";
import { Document } from "./document";
import { Members } from "./members";

export class Attributes {
    constructor(doc: Document, members: Members) {
        design();
    }

    index(parent: uint32, name: string): uint32 {
        design();
    }
    has(parent: uint32, name: string): boolean {
        design();
    }
    memorySafetyV2(doc: Document): boolean {
        design();
    }

    context(doc: Document, parent: uint32): uint32 {
        design();
    }
}

export class Usage {
    sites: uint32;
    repeatable: boolean;
    constructor(doc: Document, index: uint32) {
        design();
    }
}

export class Nulls {
    constructor(context: uint32) {
        design();
    }

    read(this: mut<Nulls>, doc: Document, index: uint32): void {
        design();
    }

    next(this: mut<Nulls>): uint32 {
        design();
    }
}
