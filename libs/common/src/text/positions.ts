import { Copy } from "lang:capabilities";
import { scalarAt, sliceUnits, unitLength, usesUtf16 } from "./units";
import { utf8Width } from "./utf8";
import { width16 } from "./utf16";

function width(code: uint32, utf16: boolean): uint32 {
    return utf16 ? width16(code) : utf8Width(code);
}

function unitWidth(code: uint32): uint32 {
    return width(code, usesUtf16());
}

// Only construction knows the original text. Validate the offset at each new receiver.
export class Position implements Copy {
    private readonly index: uint32;

    private constructor(index: uint32) {
        this.index = index;
    }

    static start(text: string): Position {
        return new Position(0);
    }
    static end(text: string): Position {
        return new Position(unitLength(text));
    }

    // Native engine boundaries count UTF-16 units on JS and C# and UTF-8 bytes on Rust and Mojo.
    static fromUnit(text: string, offset: uint32): Position | null {
        const size = unitLength(text);
        if (offset > size || (offset !== size && scalarAt(text, offset) === null)) {
            return null;
        }
        return new Position(offset);
    }

    unit(): uint32 {
        return this.index;
    }

    static at(text: string, offset: uint32, utf16: boolean): Position | null {
        if (utf16 === usesUtf16()) {
            return Position.fromUnit(text, offset);
        }
        let remaining = offset;
        let index: uint32 = 0;
        while (remaining !== 0) {
            const c = scalarAt(text, index);
            if (c === null) {
                return null;
            }
            const step = width(c, utf16);
            if (step > remaining) {
                return null;
            }
            remaining -= step;
            index += unitWidth(c);
        }
        return new Position(index);
    }

    compare(other: Position): int32 {
        if (this.index === other.index) {
            return 0;
        }
        return this.index < other.index ? -1 : 1;
    }
}

export function checkedUnit(text: string, p: Position): uint32 {
    const index = p.unit();
    if (index !== unitLength(text) && scalarAt(text, index) === null) {
        throw new Error("The position is not at the start of a character of this text");
    }
    return index;
}

function offset(text: string, p: Position, utf16: boolean): uint32 {
    const last = checkedUnit(text, p);
    if (utf16 === usesUtf16()) {
        return last;
    }
    let count: uint32 = 0;
    let index: uint32 = 0;
    while (index < last) {
        const c = scalarAt(text, index);
        if (c === null) {
            throw new Error("The position is not at the start of a character of this text");
        }
        count += width(c, utf16);
        index += unitWidth(c);
    }
    return count;
}

export function code(this: string, p: Position): uint32 | null {
    const index = p.unit();
    const value = scalarAt(this, index);
    if (value === null && index !== unitLength(this)) {
        throw new Error("The position is not at the start of a character of this text");
    }
    return value;
}

export function next(this: string, p: Position): Position | null {
    const c = code(this, p);
    return c === null ? null : Position.fromUnit(this, p.unit() + unitWidth(c));
}

export function previous(this: string, p: Position): Position | null {
    let index = checkedUnit(this, p);
    while (index !== 0) {
        index -= 1;
        const prior = Position.fromUnit(this, index);
        if (prior !== null) {
            return prior;
        }
    }
    return null;
}

export function after(this: string, p: Position, part: string): Position | null {
    let index = checkedUnit(this, p);
    for (const c of part) {
        const value = scalarAt(this, index);
        if (value === null || value !== c.code) {
            return null;
        }
        index += unitWidth(value);
    }
    return Position.fromUnit(this, index);
}

export function start(this: string): Position {
    return Position.start(this);
}
export function end(this: string): Position {
    return Position.end(this);
}
export function offset8(this: string, p: Position): uint32 {
    return offset(this, p, false);
}
export function offset16(this: string, p: Position): uint32 {
    return offset(this, p, true);
}
export function at8(this: string, offset: uint32): Position | null {
    return Position.at(this, offset, false);
}
export function at16(this: string, offset: uint32): Position | null {
    return Position.at(this, offset, true);
}

export function slice(this: string, from: Position): string {
    return sliceUnits(this, checkedUnit(this, from), unitLength(this));
}

export function slice(this: string, from: Position, to: Position): string {
    const first = checkedUnit(this, from);
    const last = checkedUnit(this, to);
    if (last < first) {
        throw new Error("The end is before the start");
    }
    return sliceUnits(this, first, last);
}
