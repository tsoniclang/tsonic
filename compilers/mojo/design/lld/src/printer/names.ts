/** [lld] For a source scope give ready authored spellings precedence over transformed spellings, then assign generated names. If styling collapsed two names, try a value role before a numeric suffix. */
import type { Tree } from "../tree/tree.js";
/** [lld] Before allocating each scope, count generated stems and reserve all authored spellings. Take authored bindings first. For a generated binding try the preferred spelling and every stored alternative in order before numbering it from firstSuffix. Skip occupied and reserved words. Release counts and choices with the scope. Use one allocated name at every reference to the binding. */
import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import { type mut, type uint32 } from "@platform/core";
import type { Binding } from "../tree/binding.js";
import type { Import } from "../tree/item.js";
import type { Rows } from "../tree/rows.js";

export class Names {
    constructor(bindings: Rows<Binding>) {
        design();
    }

    reserve(this: mut<Names>, bindings: Rows<Binding>): void {
        design();
    }

    intrinsic(this: mut<Names>, name: string): string {
        design();
    }

    hiddenCount(): uint32 {
        design();
    }
    hiddenName(position: uint32): string {
        design();
    }
    hiddenAlias(position: uint32): string | null {
        design();
    }

    enter(): uint32 {
        design();
    }

    receiver(this: mut<Names>, taken: boolean): void {
        design();
    }

    leave(this: mut<Names>, mark: uint32): void {
        design();
    }

    plan(this: mut<Names>, id: Id<Binding>, bindings: Rows<Binding>): void {
        design();
    }

    allocate(this: mut<Names>, tree: Tree): void {
        design();
    }

    /** [lld] A receiver preclaims self. For a conflicting declaration try _self before numbering. A keyword in an unescaped capture position uses the same prefix. Respect preclaimed names in that scope and assign the resulting identity once. */
    /** [lld] Keep the local name that the author chose. For a conflict take the own name of the definition, then the last path component as a prefix, adding enclosing components until the key is free. Allocate in the same table as every other name. */
    imported(this: mut<Names>, item: Import, tree: Tree): void {
        design();
    }

    give(this: mut<Names>, id: Id<Binding>, tree: Tree): void {
        design();
    }

    declared(id: Id<Binding>): boolean {
        design();
    }

    of(id: Id<Binding>): string {
        design();
    }
}
