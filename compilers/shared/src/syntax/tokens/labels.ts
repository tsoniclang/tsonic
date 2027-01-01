import { type owned, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";

export const noLoop = "A label stands before while, do or for.";
export const noLabel = "No loop around this place has this label.";
export const secondLabel = "A loop around this one has this label already.";

// The name before a loop.
export class Label implements ImplicitlyCopyable {
    readonly name: string;
    readonly site: Span;

    constructor(name: owned<string>, site: Span) {
        this.name = name;
        this.site = site;
    }
}

// The loops that are open in one function. A jump names one by the number of loops on the way there.
export class Labels {
    private rows: List<Label | null>;
    // The loops before this one belong to the function around an arrow.
    private floor: uint32;

    constructor() {
        this.rows = createList<Label | null>();
        this.floor = 0;
    }

    open(this: mut<Labels>, label: Label | null): void {
        appendRow<Label | null>(this.rows, label);
    }
    close(this: mut<Labels>): void {
        popRow(this.rows);
    }

    // The body of an arrow has loops of its own.
    begin(this: mut<Labels>): uint32 {
        const outside = this.floor;
        this.floor = rowCount(this.rows);
        return outside;
    }

    end(this: mut<Labels>, outside: uint32): void {
        this.floor = outside;
    }

    // How many loops a jump to this label passes.
    passed(name: string): uint32 | null {
        for (let i = rowCount(this.rows); i > this.floor; i -= 1) {
            const row = rowAt(this.rows, i - 1);
            if (row !== null && row.name === name) {
                return rowCount(this.rows) - i;
            }
        }
        return null;
    }

    site(passed: uint32): Span | null {
        const row = rowAt(this.rows, rowCount(this.rows) - 1 - passed);
        return row === null ? null : row.site;
    }
}
