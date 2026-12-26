import { TextIndex } from "@base/text/text-index";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { scalarAt, unitLength } from "@platform/strings";

// Paths are Rust names supplied by the caller. No expressions or item text.
export function validPath(text: string): boolean {
    let first = true;
    for (let i: uint32 = 0; i < unitLength(text); i += 1) {
        const c = scalarAt(text, i);
        if (c === null) return false;
        if (c === 58 && !first) {
            i += 1;
            if (i === unitLength(text)) return false;
            const next = scalarAt(text, i);
            if (next === null || next !== 58) return false;
            first = true;
        } else if (c === 95 || (c >= 65 && c <= 90) || (c >= 97 && c <= 122)) first = false;
        else if (first || c < 48 || c > 57) return false;
    }
    return !first;
}

export class Link implements ImplicitlyCopyable {
    readonly path: string;
    readonly count: uint32;
    readonly error: string;
    readonly waits: boolean;
    readonly start: uint32;

    constructor(path: string, count: uint32, error: string, waits: boolean, start: uint32) {
        this.path = path;
        this.count = count;
        this.error = error;
        this.waits = waits;
        this.start = start;
    }
}

// A row becomes visible only once all its conversions and effects are present.
export class Links {
    private ids: TextIndex;
    private rows: List<Link>;
    private path: string;
    private count: uint32;
    private values: List<string>;

    constructor() {
        this.ids = new TextIndex(0xffff_fff0);
        this.rows = createList<Link>();
        this.path = "";
        this.count = 0;
        this.values = createList<string>();
    }

    begin(this: mut<Links>, id: string, path: string): void {
        if (this.ids.count() !== rowCount(this.rows)) throw new Error("Missing linkNeeds");
        const index = this.ids.intern(id);
        if (index === null || index !== rowCount(this.rows)) throw new Error("Duplicate Rust link");
        this.path = path;
        this.count = 0;
    }

    value(this: mut<Links>, conversion: string): void {
        if (this.ids.count() === rowCount(this.rows)) throw new Error("Missing linkFunction");
        appendRow(this.values, conversion);
        this.count += 1;
    }

    finish(this: mut<Links>, error: string, waits: boolean): void {
        if (this.ids.count() === rowCount(this.rows)) throw new Error("Missing linkFunction");
        appendRow(this.rows, new Link(this.path, this.count, error, waits, rowCount(this.values) - this.count));
    }

    conversion(link: Link, index: uint32): string {
        if (index >= link.count) throw new Error("Missing Rust conversion");
        return rowAt(this.values, link.start + index);
    }

    find(id: string): Link | null {
        const index = this.ids.lookup(id);
        if (index === null || index >= rowCount(this.rows)) return null;
        return rowAt(this.rows, index);
    }
}
