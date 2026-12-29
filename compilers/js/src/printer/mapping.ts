import { TextIndex } from "@base/text/text-index";
import { appendRow, createList, type List } from "@platform/list";
import { concat } from "../platform/format.js";
import { type ImplicitlyCopyable, move, Error, type mut, type uint32 } from "@platform/core";
import { sliceUnits } from "@platform/strings";
import { appendText, createText, finishText, type TextPieces } from "@platform/unicode";
import type { Mark } from "../tree/mark.js";

function digit(value: uint32): string {
    const text = sliceUnits("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", value, value + 1);
    if (text === null) {
        throw new Error("Invalid digit of a mapping");
    }
    return text;
}

// The lowest bit is the sign.
function difference(from: uint32, to: uint32): uint32 {
    return to >= from ? (to - from) * 2 : (from - to) * 2 + 1;
}

// A place in the text of the output, from 0.
export class Spot implements ImplicitlyCopyable {
    readonly line: uint32;
    readonly column: uint32;

    constructor(line: uint32, column: uint32) {
        this.line = line;
        this.column = column;
    }
}

// The field `mappings` of a source map. A segment says from which place of the source the text of the output comes, up to the
// next segment. All its numbers are differences to the segment before it.
export class Mapping {
    private out: TextPieces;
    // The spot of the last segment. The columns begin again in each line.
    private line: uint32;
    private column: uint32;
    // Whether the line has a segment.
    private begun: boolean;
    // The place of the last segment that has one.
    private readonly home: string;
    private usedHome: boolean;
    private foreign: TextIndex;
    private source: uint32;
    // Before the first source delta, only if a foreign segment precedes home.
    private head: string | null;
    private sourceLine: uint32;
    private sourceColumn: uint32;
    // The number of the mark of the last segment, or zero if it has no place in the source.
    private last: uint32;

    constructor(home: string) {
        this.home = home;
        this.usedHome = false;
        this.foreign = new TextIndex(0xffff_fff0);
        this.source = 0;
        this.head = null;
        this.out = createText();
        this.line = 0;
        this.column = 0;
        this.begun = false;
        this.sourceLine = 0;
        this.sourceColumn = 0;
        this.last = 0;
    }

    // From this spot on the text comes from the mark with the number, or from none for zero. A line of the output needs a segment
    // of its own, because a reader does not look for the place in the line before it.
    segment(this: mut<Mapping>, spot: Spot, number: uint32, mark: Mark | null): void {
        if (number === this.last && (number === 0 || spot.line === this.line)) {
            return;
        }
        while (this.line < spot.line) {
            appendText(this.out, ";");
            this.line += 1;
            this.column = 0;
            this.begun = false;
        }
        if (this.begun) {
            appendText(this.out, ",");
        }
        const step = difference(this.column, spot.column);
        this.write(step);
        this.column = spot.column;
        this.begun = true;
        this.last = number;
        if (mark === null) {
            return;
        }
        this.path(mark.source);
        const line = difference(this.sourceLine, mark.line);
        this.write(line);
        const column = difference(this.sourceColumn, mark.column);
        this.write(column);
        this.sourceLine = mark.line;
        this.sourceColumn = mark.column;
    }

    // Reserve index zero for home. With no home, every foreign index
    // decreases by one, so just the first delta changes.
    private path(this: mut<Mapping>, path: string): void {
        let next: uint32 = 0;
        if (path === this.home) {
            this.usedHome = true;
        } else {
            const index = this.foreign.intern(path);
            if (index === null) {
                throw new Error("Too many source paths");
            }
            next = index + 1;
        }
        if (!this.usedHome && this.source === 0) {
            this.head = finishText(this.out);
            this.out = createText();
        } else {
            const delta = difference(this.source, next);
            this.write(delta);
        }
        this.source = next;
    }

    paths(): List<string> | null {
        if (this.home === "" && this.foreign.count() === 0) {
            return null;
        }
        let paths = createList<string>();
        if (this.usedHome) {
            appendRow(paths, this.home);
        }
        for (let i: uint32 = 0; i < this.foreign.count(); i += 1) {
            appendRow(paths, this.foreign.key(i));
        }
        return move(paths);
    }

    // Groups of five bits, the lowest first.
    private write(this: mut<Mapping>, first: uint32): void {
        let rest = first;
        while (rest >= 32) {
            appendText(this.out, digit(32 + (rest % 32)));
            rest = (rest - (rest % 32)) / 32;
        }
        appendText(this.out, digit(rest));
    }

    // Node does not see a segment without a source if it is the last thing.
    finish(this: mut<Mapping>): string {
        if (this.last === 0 && this.begun) {
            appendText(this.out, ";");
        }
        const text = finishText(this.out);
        const head = this.head;
        if (head === null) {
            return text;
        }
        return concat(concat(head, this.usedHome ? "C" : "A"), text);
    }
}
