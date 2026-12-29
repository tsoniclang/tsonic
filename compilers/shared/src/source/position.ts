import { Uint32Vector } from "../base/identity/uint32-vector.js";
import type { Units } from "../base/text/units.js";
import { type ImplicitlyCopyable, move, type mut, type uint32 } from "../platform/core.js";

export class Position implements ImplicitlyCopyable {
    readonly line: uint32;
    readonly column: uint32;

    constructor(line: uint32, column: uint32) {
        this.line = line;
        this.column = column;
    }
}

// The offsets at which the lines of a text begin.
export class Lines {
    private starts: Uint32Vector;

    constructor() {
        this.starts = new Uint32Vector(0xffff_ffff);
        this.starts.append(0);
    }

    count(): uint32 {
        return this.starts.count();
    }
    begin(this: mut<Lines>, offset: uint32): void {
        this.starts.append(offset);
    }
    truncate(this: mut<Lines>, count: uint32): void {
        this.starts.truncate(count);
    }

    // For offsets outside of the compiler.
    outside(units: Units): Lines {
        let result = new Lines();
        for (let line: uint32 = 1; line < this.count(); line += 1) {
            result.begin(units.outside(this.starts.at(line)));
        }
        return move(result);
    }

    at(offset: uint32): Position {
        const line = this.starts.last(offset);
        return new Position(line, offset - this.starts.at(line));
    }
}

export class BeyondScan implements ImplicitlyCopyable {
    readonly limit: uint32;

    constructor(limit: uint32) {
        this.limit = limit;
    }
}

export type LineLookup = Position | BeyondScan;
