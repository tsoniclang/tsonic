import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import { type mut, type uint32 } from "@platform/core";
import { type Binding } from "../tree/binding.js";
import type { Rows } from "../tree/rows.js";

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

    /** [lld] Count preferred stems from mark, reserve authored names and unique generated names, then assign only unresolved names a free suffix. Undo reservations on leave. */
    assign(this: mut<Names>, mark: uint32, bindings: Rows<Binding>): void {
        design();
    }

    of(id: Id<Binding>): string {
        design();
    }
}
