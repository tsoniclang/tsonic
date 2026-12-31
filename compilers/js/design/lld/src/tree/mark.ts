import type { Run } from "./run.js";
import { design } from "../../design.js";
import type { ImplicitlyCopyable, mut, uint32 } from "@platform/core";

export const declarationNote: uint32 = 0;
export const classNote: uint32 = 1;
export const fieldNote: uint32 = 2;
export const beforeNote: uint32 = 3;
export const afterNote: uint32 = 4;

/** [lld] One comment attached to a surviving native item, without source delimiters. */
export class Comment implements ImplicitlyCopyable {
    readonly doc: boolean;
    readonly lines: Run<string>;

    constructor(doc: boolean, lines: Run<string>) {
        design();
    }
}

export class Mark implements ImplicitlyCopyable {
    /** [lld] The file that a source map names. */
    readonly source: string;
    /** [lld] The module as its package names it, for the place of an error. */
    readonly module: string;
    readonly line: uint32;
    readonly column: uint32;

    constructor(source: string, module: string, line: uint32, column: uint32) {
        design();
    }

    same(other: Mark): boolean {
        design();
    }
}

export class RowMarks {
    constructor() {
        design();
    }

    fill(this: mut<RowMarks>, rows: uint32, number: uint32): void {
        design();
    }

    at(row: uint32, current: uint32): uint32 {
        design();
    }
}
