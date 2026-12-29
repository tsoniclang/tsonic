/** [lld]
 * Data and work: `Lines`, where the lines of a text begin; `Position(line, column)` or `BeyondScan(limit)`
 * Excludes: rescanning missing text
 */

import { design } from "../design.js";
import type { Units } from "../base/text/units.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";

export class Position implements ImplicitlyCopyable {
    readonly line: uint32;
    readonly column: uint32;

    constructor(line: uint32, column: uint32) {
        design();
    }
}

export class Lines {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }
    begin(this: mut<Lines>, offset: uint32): void {
        design();
    }
    truncate(this: mut<Lines>, count: uint32): void {
        design();
    }

    outside(units: Units): Lines {
        design();
    }

    at(offset: uint32): Position {
        design();
    }
}

export class BeyondScan implements ImplicitlyCopyable {
    readonly limit: uint32;

    constructor(limit: uint32) {
        design();
    }
}

export type LineLookup = Position | BeyondScan;
