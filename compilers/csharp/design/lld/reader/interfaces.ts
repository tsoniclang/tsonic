import { design } from "../design.js";
import { Document } from "./packages/document";

export function base(doc: Document, type: uint32): string {
    design();
}

export function providerOwner(doc: Document, row: uint32): boolean {
    design();
}

export function contracts(doc: Document, type: uint32): string[] {
    design();
}

export function valueType(doc: Document, type: uint32): boolean {
    design();
}
