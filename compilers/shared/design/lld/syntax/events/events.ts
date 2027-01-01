/** [lld]
 * Data and work: Postorder `Completion(data, span, width)`, pending roots and child view
 * Excludes: translating a tag to a production
 */

import { design } from "../../design.js";
import { type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import { Child, Siblings } from "../nodes/children.js";
import type { NameRole } from "../tokens/leaves.js";
import type { Production } from "../nodes/production.js";

export class Spelling implements ImplicitlyCopyable {
    readonly role: NameRole;
    readonly decoded: string | null;

    constructor(role: NameRole, decoded: owned<string | null>) {
        design();
    }
}

type Content = Production | Spelling;

export class Completion implements ImplicitlyCopyable {
    readonly data: Content;
    readonly span: Span;
    readonly width: uint32;

    /** [lld] Take the supplied payload into this event once. */
    constructor(data: owned<Content>, span: Span, width: uint32) {
        design();
    }
}

export class Completions {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32): Completion {
        design();
    }
    lastEnd(): uint32 {
        design();
    }
    nextChild(first: uint32): Child {
        design();
    }
    rootCount(): uint32 {
        design();
    }
    root(slot: uint32): uint32 {
        design();
    }

    discard(this: mut<Completions>, first: uint32): void {
        design();
    }

    text(this: mut<Completions>, role: NameRole, span: Span, decoded: string | null): void {
        design();
    }

    leaf(this: mut<Completions>, data: owned<Content>, span: Span): void {
        design();
    }

    open(this: mut<Completions>): Completion {
        design();
    }

    /** [lld] Transfer the replacement production while keeping the existing span and width. */
    replace(this: mut<Completions>, slot: uint32, data: owned<Production>): void {
        design();
    }

    /** [lld] Transfer the completed production into its parent event in postorder. */
    close(this: mut<Completions>, data: owned<Production>, span: Span, first: uint32): void {
        design();
    }
}

export class Children {
    readonly count: uint32;

    constructor(events: Completions, first: uint32) {
        design();
    }

    at(slot: uint32): Child {
        design();
    }

    last(): Child {
        design();
    }
    optional(slot: uint32): Child | null {
        design();
    }
    from(first: uint32): Siblings {
        design();
    }

    data(slot: uint32): Content | null {
        design();
    }
}
