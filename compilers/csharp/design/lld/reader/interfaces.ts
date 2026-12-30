import { design } from "../design.js";
import { Document } from "./packages/document";

export function base(doc: Document, type: uint32): string {
    design();
}

/** [lld] The type names Tsonic.Native.Owner in its own interface rows, and the inspected image defines that interface. IDisposable alone is no evidence. */
export function providerOwner(doc: Document, row: uint32): boolean {
    design();
}

export function contracts(doc: Document, type: uint32): string[] {
    design();
}

export function valueType(doc: Document, type: uint32): boolean {
    design();
}

/** [lld] "owner" for a class owner, "value owner" for a struct owner, otherwise empty. The type link carries it to the writer. */
export function ownership(doc: Document, row: uint32): string {
    design();
}
