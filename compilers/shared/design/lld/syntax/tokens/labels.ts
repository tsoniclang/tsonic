/** [lld]
 * Owns: the labels of the open loops, and LOOP04
 */

import { design } from "../../design.js";
import { type owned, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";

export const noLoop = "A label stands before while, do or for.";
export const noLabel = "No loop around this place has this label.";
export const secondLabel = "A loop around this one has this label already.";

export class Label implements ImplicitlyCopyable {
    readonly name: string;
    readonly site: Span;

    constructor(name: owned<string>, site: Span) {
        design();
    }
}

export class Labels {
    constructor() {
        design();
    }

    open(this: mut<Labels>, label: Label | null): void {
        design();
    }
    close(this: mut<Labels>): void {
        design();
    }

    begin(this: mut<Labels>): uint32 {
        design();
    }

    end(this: mut<Labels>, outside: uint32): void {
        design();
    }

    passed(name: string): uint32 | null {
        design();
    }

    site(passed: uint32): Span | null {
        design();
    }
}
