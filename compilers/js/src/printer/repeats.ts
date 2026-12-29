import type { Id } from "@base/identity/id";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { appendRow, createList, exchangeRow, type List, rowAt } from "@platform/list";
import type { ImplicitlyCopyable, mut, uint32 } from "@platform/core";
import { concat } from "../platform/format.js";
import type { Statement } from "../tree/statement.js";

// How many statements one text has at most.
const most: uint32 = 64;

// The text of some statements with the line break after each, and the statement that follows them.
export class Kept implements ImplicitlyCopyable {
    readonly text: string;
    // How many line breaks it has.
    readonly rows: uint32;
    readonly count: uint32;
    readonly rest: Id<Statement>;

    constructor(text: string, rows: uint32, count: uint32, rest: Id<Statement>) {
        this.text = text;
        this.rows = rows;
        this.count = count;
        this.rest = rest;
    }
}

// The texts of the statements that several blocks share. A text depends on the depth only.
export class Repeats {
    // For each `Tail` one more than its position in the lists below, or zero.
    private places: Uint32Vector;
    // The depth at which it was printed last, and its text if that happened twice.
    private depths: Uint32Vector;
    private texts: List<Kept | null>;

    constructor() {
        this.places = new Uint32Vector(0xffff_ffff);
        this.depths = new Uint32Vector(0xffff_ffff);
        this.texts = createList<Kept | null>();
    }

    private at(id: Id<Statement>, depth: uint32): Kept | null {
        const place = this.place(id);
        return place === 0 || this.depths.at(place - 1) !== depth ? null : rowAt(this.texts, place - 1);
    }

    // The text that begins with this `Tail`. It grows by the text after it each time.
    text(this: mut<Repeats>, id: Id<Statement>, depth: uint32): Kept | null {
        const own = this.at(id, depth);
        if (own === null || own.count === most) {
            return own;
        }
        const next = this.at(own.rest, depth);
        if (next === null || own.count + next.count > most) {
            return own;
        }
        const both = new Kept(concat(own.text, next.text), own.rows + next.rows, own.count + next.count, next.rest);
        this.keep(id, both);
        return both;
    }

    // Whether it was printed at this depth before. From now on it was.
    again(this: mut<Repeats>, id: Id<Statement>, depth: uint32): boolean {
        const place = this.place(id);
        if (place === 0) {
            appendRow<Kept | null>(this.texts, null);
            this.depths.append(depth);
            this.places.extend(id.position + 1);
            this.places.replace(id.position, this.depths.count());
            return false;
        }
        if (this.depths.at(place - 1) === depth) {
            return true;
        }
        this.depths.replace(place - 1, depth);
        exchangeRow<Kept | null>(this.texts, place - 1, null);
        return false;
    }

    keep(this: mut<Repeats>, id: Id<Statement>, text: Kept): void {
        const place = this.place(id) - 1;
        exchangeRow<Kept | null>(this.texts, place, text);
    }

    private place(id: Id<Statement>): uint32 {
        return id.position < this.places.count() ? this.places.at(id.position) : 0;
    }
}
