import { Text } from "./native/Text.cs";
import { attr, native } from "lang:attributes";

// Offsets count native units. An interior offset or the end has no scalar.
attr(
    native({
        binds: Text.unitLength,
        comptimeBody: unitLengthHere,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
    {
        text: native({ escapes: "no" }),
    },
);
export declare function unitLength(text: string): uint32;
attr(
    native({
        binds: Text.utf8Length,
        comptimeBody: utf8LengthHere,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
    {
        text: native({ escapes: "no" }),
    },
);
export declare function utf8Length(text: string): uint32;
attr(
    native({
        binds: Text.scalarAt,
        comptimeBody: scalarAtHere,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
    {
        text: native({ escapes: "no" }),
        offset: native({ escapes: "no" }),
    },
);
export declare function scalarAt(text: string, offset: uint32): uint32 | null;
attr(
    native({
        binds: Text.compareScalars,
        comptimeBody: compareScalarsHere,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
    {
        left: native({ escapes: "no" }),
        right: native({ escapes: "no" }),
    },
);
export declare function compareScalars(left: string, right: string): int32;
attr(
    native({
        binds: Text.findUnits,
        comptimeBody: findUnitsHere,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
    {
        text: native({ escapes: "no" }),
        part: native({ escapes: "no" }),
        from: native({ escapes: "no" }),
    },
);
export declare function findUnits(text: string, part: string, from: uint32): uint32 | null;
attr(
    native({
        binds: Text.sliceUnits,
        comptimeBody: sliceUnitsHere,
        thread: "any",
        requires: "nothing",
        fails: true,
        reenters: false,
    }),
    {
        text: native({ escapes: "no" }),
        first: native({ escapes: "no" }),
        last: native({ escapes: "no" }),
    },
);
export declare function sliceUnits(text: string, first: uint32, last: uint32): string;
attr(
    native({
        binds: Text.scalarText,
        comptimeBody: scalarTextHere,
        thread: "any",
        requires: "nothing",
        fails: true,
        reenters: false,
    }),
    {
        code: native({ escapes: "no" }),
    },
);
export declare function scalarText(code: uint32): string;

attr(
    native({
        binds: Text.joined,
        comptimeBody: joinedHere,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
    {
        parts: native({ escapes: "no" }),
        separator: native({ escapes: "no" }),
    },
);
export declare function joined(parts: Slice<string>, separator: string): string;
// Null for bytes that are not UTF-8.
attr(
    native({
        binds: Text.decode,
        comptimeBody: decodeHere,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
    {
        bytes: native({ escapes: "no" }),
    },
);
export declare function decode(bytes: Slice<uint8>): string | null;

// These functions execute only when the compiler evaluates a paired call.
function widthHere(code: uint32): uint32 {
    return code < 0x10000 ? 1 : 2;
}

function unitLengthHere(text: string): uint32 {
    let size: uint32 = 0;
    for (const c of text) {
        size += widthHere(c.code);
    }
    return size;
}

function scalarAtHere(text: string, offset: uint32): uint32 | null {
    let at: uint32 = 0;
    for (const c of text) {
        if (at === offset) {
            return c.code;
        }
        if (at > offset) {
            break;
        }
        at += widthHere(c.code);
    }
    return null;
}

function sliceUnitsHere(text: string, first: uint32, last: uint32): string {
    let at: uint32 = 0;
    let result = "";
    for (const c of text) {
        if (at >= last) {
            break;
        }
        const next = at + widthHere(c.code);
        if (at < first && first < next) {
            throw new Error("The index is out of range");
        }
        if (at >= first) {
            result += `${c}`;
        }
        at = next;
    }
    if (first > last || at !== last) {
        throw new Error("The index is out of range");
    }
    return result;
}

function scalarTextHere(code: uint32): string {
    if (code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
        throw new Error("The value is not a Unicode scalar");
    }
    return `${char(code)}`;
}

function utf8LengthHere(text: string): uint32 {
    let size: uint32 = 0;
    for (const c of text) {
        const code = c.code;
        size += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    }
    return size;
}

function compareScalarsHere(left: string, right: string): int32 {
    if (left === right) {
        return 0;
    }
    let codes: uint32[] = [];
    for (const c of right) {
        codes.push(c.code);
    }
    let i: uint32 = 0;
    for (const c of left) {
        if (i === codes.len()) {
            return 1;
        }
        const other = codes[i];
        if (c.code !== other) {
            return c.code < other ? -1 : 1;
        }
        i += 1;
    }
    return -1;
}

function findUnitsHere(text: string, part: string, from: uint32): uint32 | null {
    let pattern: uint32[] = [];
    let prefix: uint32[] = [];
    let length: uint32 = 0;
    for (const c of part) {
        while (length !== 0 && pattern[length] !== c.code) {
            length = prefix[length - 1];
        }
        if (pattern.len() !== 0 && pattern[length] === c.code) {
            length += 1;
        }
        pattern.push(c.code);
        prefix.push(length);
    }
    const size = unitLengthHere(part);
    let at: uint32 = 0;
    let matched: uint32 = 0;
    for (const c of text) {
        const next = at + widthHere(c.code);
        if (at < from && from < next) {
            return null;
        }
        if (at >= from) {
            if (size === 0) {
                return at;
            }
            while (matched !== 0 && pattern[matched] !== c.code) {
                matched = prefix[matched - 1];
            }
            if (pattern[matched] === c.code) {
                matched += 1;
                if (matched === pattern.len()) {
                    return next - size;
                }
            }
        }
        at = next;
    }
    return size === 0 && at === from ? at : null;
}

function joinedHere(parts: Slice<string>, separator: string): string {
    let result = "";
    let first = true;
    for (const part of parts) {
        if (!first) {
            result += separator;
        }
        result += part;
        first = false;
    }
    return result;
}

function decodeHere(bytes: Slice<uint8>): string | null {
    let text = "";
    let at: uint32 = 0;
    while (at < bytes.len()) {
        const first = uint32(bytes[at]);
        const width: uint32 =
            first < 0x80 ? 1 : first < 0xc2 ? 0 : first < 0xe0 ? 2 : first < 0xf0 ? 3 : first < 0xf5 ? 4 : 0;
        if (width === 0 || width > bytes.len() - at) {
            return null;
        }
        const marked: uint32 = 0x7f >> width;
        let code = width === 1 ? first : first & marked;
        for (let i: uint32 = 1; i < width; i += 1) {
            const next = uint32(bytes[at + i]);
            if ((next & 0xc0) !== 0x80) {
                return null;
            }
            code = (code << 6) | (next & 0x3f);
        }
        const least: uint32 = width === 4 ? 0x10000 : width === 3 ? 0x800 : 0;
        if (code < least || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
            return null;
        }
        text += scalarTextHere(code);
        at += width;
    }
    return text;
}
