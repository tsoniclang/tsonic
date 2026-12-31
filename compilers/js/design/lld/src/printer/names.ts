import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import { type mut, type uint32 } from "@platform/core";
import { type Binding } from "../tree/binding.js";
import type { Tree } from "../tree/tree.js";

export class Names {
    constructor(bindings: uint32) {
        design();
    }

    enter(): uint32 {
        design();
    }

    leave(this: mut<Names>, mark: uint32): void {
        design();
    }

    /** [lld] Record a declaration in the current scope, in source order. */
    add(this: mut<Names>, id: Id<Binding>): void {
        design();
    }

    /** [lld] Resolve forbidden words with the fixed native prefix before suffixes. Protect only referenced native globals. Legal authored names take precedence over prefixed ones. Alias generated imports used by a routine with a competing authored local. Permit an authored local to hide an unreferenced module binding, restoring that binding when the local scope closes. Reserve authored names from mark first. Try the shared spellings in order. Assign free suffixes of the first choice only after other options conflict. Undo reservations on leave. */
    assign(this: mut<Names>, mark: uint32, tree: Tree): void {
        design();
    }

    of(id: Id<Binding>): string {
        design();
    }
}
