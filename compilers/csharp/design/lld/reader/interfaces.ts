import { design } from "../design.js";
import { Assemblies, Assembly } from "./packages/assemblies";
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

/** [lld] The interface rows of the type itself name System.IDisposable of another assembly, or of the framework image that defines it. */
export function disposes(source: Assembly, row: uint32): boolean {
    design();
}

/** [lld] "owner" for a disposable class, "value owner" for a disposable struct, otherwise empty. Walks the base classes, also a constructed one, through the inspected assemblies. The type link carries it to the writer, which asks for it where an author states an owner. */
export function ownership(set: Assemblies, path: string): string {
    design();
}
