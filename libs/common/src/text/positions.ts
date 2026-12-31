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

// A native offset is private and always lies on a scalar boundary.
export class Position implements Copy {
    private readonly text: string;
    private readonly index: uint32;

    private constructor(text: string, index: uint32) {
        this.text = text;
        this.index = index;
    }

    static start(text: string): Position {
        return new Position(text, 0);
    }
    static end(text: string): Position {
        return new Position(text, unitLength(text));
    }

    // Native engine boundaries count UTF-16 units on JS and C# and UTF-8 bytes on Rust and Mojo.
    static fromUnit(text: string, offset: uint32): Position | null {
        const size = unitLength(text);
        if (offset > size || (offset !== size && scalarAt(text, offset) === null)) {
            return null;
        }
        return new Position(text, offset);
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
        return new Position(text, index);
    }

    private check(text: string): void {
        if (this.text !== text) {
            throw new Error("The position belongs to another text");
        }
    }

    offset(text: string, utf16: boolean): uint32 {
        this.check(text);
        return utf16 === usesUtf16() ? this.index : this.convertOffset(utf16);
    }

    private convertOffset(utf16: boolean): uint32 {
        let count: uint32 = 0;
        let index: uint32 = 0;
        while (index < this.index) {
            const code = scalarAt(this.text, index);
            if (code === null) {
                throw new Error("Invalid scalar boundary");
            }
            count += width(code, utf16);
            index += unitWidth(code);
        }
        return count;
    }

    compare(other: Position): int32 {
        this.check(other.text);
        if (this.index === other.index) {
            return 0;
        }
        return this.index < other.index ? -1 : 1;
    }

    code(): uint32 | null {
        return scalarAt(this.text, this.index);
    }

    next(): Position | null {
        const code = this.code();
        return code === null ? null : new Position(this.text, this.index + unitWidth(code));
    }

    previous(): Position | null {
        let index = this.index;
        while (index !== 0) {
            index -= 1;
            if (scalarAt(this.text, index) !== null) {
                return new Position(this.text, index);
            }
        }
        return null;
    }

    after(part: string): Position | null {
        let index = this.index;
        for (const c of part) {
            const code = scalarAt(this.text, index);
            if (code === null || code !== c.code) {
                return null;
            }
            index += unitWidth(code);
        }
        return new Position(this.text, index);
    }
}

export function start(this: string): Position {
    return Position.start(this);
}
export function end(this: string): Position {
    return Position.end(this);
}
export function offset8(this: string, p: Position): uint32 {
    return p.offset(this, false);
}
export function offset16(this: string, p: Position): uint32 {
    return p.offset(this, true);
}
export function at8(this: string, offset: uint32): Position | null {
    return Position.at(this, offset, false);
}
export function at16(this: string, offset: uint32): Position | null {
    return Position.at(this, offset, true);
}

export function slice(this: string, from: Position): string {
    return sliceUnits(this, from.offset(this, usesUtf16()), unitLength(this));
}

export function slice(this: string, from: Position, to: Position): string {
    const first = from.offset(this, usesUtf16());
    const last = to.offset(this, usesUtf16());
    if (last < first) {
        throw new Error("The end is before the start");
    }
    return sliceUnits(this, first, last);
}
