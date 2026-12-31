/** [lld] Before allocating each scope, count generated stems and reserve all authored spellings. A unique stem takes its plain form when free. Number competing generated stems from firstSuffix, skipping occupied and reserved words. Release counts and choices with the scope. Use one allocated name at every reference to the binding. */
import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import { type mut, type uint32 } from "@platform/core";
import type { Binding } from "../tree/binding.js";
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

    allocate(this: mut<Names>, bindings: Rows<Binding>): void {
        design();
    }

    give(this: mut<Names>, id: Id<Binding>, bindings: Rows<Binding>): void {
        design();
    }

    declared(id: Id<Binding>): boolean {
        design();
    }

    of(id: Id<Binding>): string {
        design();
    }
}
