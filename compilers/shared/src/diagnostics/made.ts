import { compareScalars } from "../base/text/text-order.js";
import { Units } from "../base/text/units.js";
import {
    type borrow,
    Error,
    move,
    type ImplicitlyCopyable,
    type mut,
    type owned,
    type uint32,
} from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import { sliceUnits } from "../platform/strings.js";
import type { Span } from "../source/span.js";
import { type Location, type SourceIndex, TextPlace } from "./location.js";

// An application of a generic function that leads to a text.
export class Application implements ImplicitlyCopyable {
    // The function with its closed types.
    readonly name: string;
    // The place that asked for it first.
    readonly site: Span;

    constructor(name: owned<string>, site: Span) {
        this.name = name;
        this.site = site;
    }
}

// The same for a reader.
export class LocatedApplication {
    readonly name: string;
    readonly site: Location;

    constructor(name: owned<string>, site: Location) {
        this.name = name;
        this.site = site;
    }
}

// A text that a `code` has got.
export class MadeText {
    readonly site: Span;
    readonly text: string;
    // The innermost application first. The site of the last one can lie in another text, whose applications go on from there.
    readonly applications: List<Application>;

    constructor(site: Span, text: owned<string>, applications: owned<List<Application>>) {
        this.site = site;
        this.text = text;
        this.applications = move(applications);
    }
}

// From a place in a text to the `code` that asked for it. The texts have the numbers of their keys, which begin with 1.
export class MadeTexts {
    private rows: List<MadeText>;

    constructor() {
        this.rows = createList<MadeText>();
    }

    add(this: mut<MadeTexts>, number: uint32, text: owned<MadeText>): void {
        if (number !== rowCount(this.rows) + 1) {
            throw new Error("Text of `code` out of order");
        }
        appendRow(this.rows, move(text));
    }

    // The place in a source that stands for this one.
    site(span: Span): Span {
        const number = span.key().text();
        return number === null ? span : rowAt(this.rows, number - 1).site;
    }

    // Follow the outer call through any enclosing texts, innermost first.
    follow(site: Span, result: mut<List<Application>>): void {
        let number = site.key().text();
        while (number !== null) {
            const row = this.row(number - 1);
            number = null;
            for (let position: uint32 = 0; position < rowCount(row.applications); position += 1) {
                const application = rowAt(row.applications, position);
                appendRow(result, application);
                number = application.site.key().text();
            }
        }
    }

    // The same piece of the same words, in one text or in two.
    alike(first: Span, second: Span): boolean {
        const left = this.piece(first);
        const right = this.piece(second);
        return left !== null && right !== null && compareScalars(left, right) === 0;
    }

    piece(span: Span): string | null {
        const number = span.key().text();
        return number === null ? null : sliceUnits(rowAt(this.rows, number - 1).text, span.start(), span.end());
    }

    count(): uint32 {
        return rowCount(this.rows);
    }
    row(position: uint32): borrow<MadeText, this> {
        return rowAt(this.rows, position);
    }
}

// Places in these texts as the caller sees them. Each text is read once, however many places are asked for.
export class MadePlaces {
    private readonly made: borrow<MadeTexts, made>;
    private units: List<Units>;

    constructor(made: MadeTexts) {
        this.made = made;
        this.units = createList<Units>();
        for (let position: uint32 = 0; position < made.count(); position += 1) {
            appendRow(this.units, new Units(made.row(position).text));
        }
    }

    site(span: Span): Span {
        return this.made.site(span);
    }

    // The place in its text, or null for one in a source.
    inside(span: Span): TextPlace | null {
        const number = span.key().text();
        if (number === null) {
            return null;
        }
        const extent = rowAt(this.units, number - 1).extent(span.start(), span.end());
        return new TextPlace(this.made.row(number - 1).text, extent);
    }

    locate(span: Span, lines: SourceIndex): Location {
        const inside = this.inside(span);
        return inside === null ? lines.location(span) : lines.location(this.site(span)).within(inside);
    }

    // The applications that lead to the text with this place, from the innermost one to the one that a source asks for.
    applications(span: Span, lines: SourceIndex, checks: List<Application> | null): List<LocatedApplication> {
        let result = createList<LocatedApplication>();
        if (checks !== null) {
            for (let i: uint32 = 0; i < rowCount(checks); i += 1) {
                const check = rowAt(checks, i);
                appendRow(result, new LocatedApplication(check.name, this.locate(check.site, lines)));
            }
        }
        if (span.key().text() === null) {
            return move(result);
        }
        let calls = createList<Application>();
        this.made.follow(span, calls);
        for (let i: uint32 = 0; i < rowCount(calls); i += 1) {
            const application = rowAt(calls, i);
            appendRow(result, new LocatedApplication(application.name, this.locate(application.site, lines)));
        }
        return move(result);
    }
}
