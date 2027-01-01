/** [lld]
 * Owns: from a place in a text to the `code` that asked for it
 * Must not: choose the words of a finding
 */

import { design } from "../design.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { type List } from "../platform/list.js";
import type { Span } from "../source/span.js";
import { type Location, type SourceIndex, TextPlace } from "./location.js";

export class Application implements ImplicitlyCopyable {
    readonly name: string;
    readonly site: Span;

    constructor(name: owned<string>, site: Span) {
        design();
    }
}

export class LocatedApplication {
    readonly name: string;
    readonly site: Location;

    constructor(name: owned<string>, site: Location) {
        design();
    }
}

export class MadeText {
    readonly site: Span;
    readonly text: string;
    readonly applications: List<Application>;

    constructor(site: Span, text: owned<string>, applications: owned<List<Application>>) {
        design();
    }
}

export class MadeTexts {
    constructor() {
        design();
    }

    add(this: mut<MadeTexts>, number: uint32, text: owned<MadeText>): void {
        design();
    }

    site(span: Span): Span {
        design();
    }

    follow(site: Span, result: mut<List<Application>>): void {
        design();
    }

    alike(first: Span, second: Span): boolean {
        design();
    }

    piece(span: Span): string | null {
        design();
    }
    count(): uint32 {
        design();
    }
    row(position: uint32): borrow<MadeText, this> {
        design();
    }
}

export class MadePlaces {
    constructor(made: MadeTexts) {
        design();
    }

    site(span: Span): Span {
        design();
    }

    inside(span: Span): TextPlace | null {
        design();
    }

    locate(span: Span, lines: SourceIndex): Location {
        design();
    }

    applications(span: Span, lines: SourceIndex, checks: List<Application> | null): List<LocatedApplication> {
        design();
    }
}
