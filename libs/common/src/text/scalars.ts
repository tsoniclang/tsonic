import { start, end, slice } from "./positions";
import { scalarText } from "./units";
import { utf8Width } from "./utf8";

export function isEmpty(this: string): boolean {
    return this === "";
}

export function characterCount(this: string): uint32 {
    let count: uint32 = 0;
    for (const c of this) {
        count += 1;
    }
    return count;
}

export function byteCount(this: string): uint32 {
    let count: uint32 = 0;
    for (const c of this) {
        count += utf8Width(c.code);
    }
    return count;
}

export function fromCode(code: uint32): string | null {
    if (code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
        return null;
    }
    return scalarText(code);
}

// Unicode scalar order, independent of the code units used by the platform.
export function compare(this: string, right: string): int32 {
    let a = start(this);
    let b = start(right);
    while (true) {
        const x = a.code();
        const y = b.code();
        if (x === null) {
            return y === null ? 0 : -1;
        }
        if (y === null) {
            return 1;
        }
        if (x < y) {
            return -1;
        }
        if (x > y) {
            return 1;
        }
        a = a.next() ?? end(this);
        b = b.next() ?? end(right);
    }
}

export function whiteSpace(code: uint32): boolean {
    return (
        (code >= 9 && code <= 13) ||
        code === 32 ||
        code === 0x85 ||
        code === 0xa0 ||
        code === 0x1680 ||
        (code >= 0x2000 && code <= 0x200a) ||
        code === 0x2028 ||
        code === 0x2029 ||
        code === 0x202f ||
        code === 0x205f ||
        code === 0x3000
    );
}

export function trim(this: string): string {
    let first = start(this);
    let last = end(this);
    while (first.compare(last) !== 0) {
        const value = first.code();
        if (value === null || !whiteSpace(value)) {
            break;
        }
        first = first.next() ?? last;
    }
    while (last.compare(first) !== 0) {
        const prior = last.previous();
        if (prior === null) {
            break;
        }
        const value = prior.code();
        if (value === null || !whiteSpace(value)) {
            break;
        }
        last = prior;
    }
    if (first.compare(start(this)) === 0 && last.compare(end(this)) === 0) {
        return this;
    }
    return slice(this, first, last);
}
