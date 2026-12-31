import type { Run } from "./run.js";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { ImplicitlyCopyable, mut, uint32 } from "@platform/core";

export const declarationNote: uint32 = 0;
export const classNote: uint32 = 1;
export const fieldNote: uint32 = 2;
export const beforeNote: uint32 = 3;
export const afterNote: uint32 = 4;

export class Comment implements ImplicitlyCopyable {
    readonly doc: boolean;
    readonly lines: Run<string>;

    constructor(doc: boolean, lines: Run<string>) {
        this.doc = doc;
        this.lines = lines;
    }
}

// A place in one of the source files. The line and the column begin with 0, and a column counts units of UTF-16.
export class Mark implements ImplicitlyCopyable {
    // The file that a source map names, and the module as its package names it.
    readonly source: string;
    readonly module: string;
    readonly line: uint32;
    readonly column: uint32;

    constructor(source: string, module: string, line: uint32, column: uint32) {
        this.source = source;
        this.module = module;
        this.line = line;
        this.column = column;
    }

    same(other: Mark): boolean {
        return this.source === other.source && this.line === other.line && this.column === other.column;
    }
}

// The number of the mark of each row of one table. Rows are only added, so a number counts for all rows up to the next change.
export class RowMarks {
    private numbers: Uint32Vector;

    constructor() {
        this.numbers = new Uint32Vector(0xffff_ffff);
    }

    // The rows that were added since the last call have this number.
    fill(this: mut<RowMarks>, rows: uint32, number: uint32): void {
        while (this.numbers.count() < rows) {
            this.numbers.append(number);
        }
    }

    // `current` is the number for the rows that came after the last call.
    at(row: uint32, current: uint32): uint32 {
        return row < this.numbers.count() ? this.numbers.at(row) : current;
    }
}
