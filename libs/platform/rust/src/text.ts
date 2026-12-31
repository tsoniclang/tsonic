import { str } from "std::primitive";
import { from_utf8 } from "std::str";
import { CString } from "std::ffi";

import {
    unit_length as nativeUnitLength,
    scalar_at as nativeScalarAt,
    slice_units as nativeSliceUnits,
    scalar_text as nativeScalarText,
} from "./native/text.rs";
import { attr, native } from "lang:attributes";
// Offsets count native units. An interior offset or the end has no scalar.
attr(
    native({
        binds: nativeUnitLength,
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
        binds: nativeScalarAt,
        comptimeBody: scalarAtHere,
        thread: "any",
        requires: "nothing",
        fails: false,
        reenters: false,
    }),
    {
        text: native({ escapes: "no" }),
    },
);
export declare function scalarAt(text: string, offset: uint32): uint32 | null;
attr(
    native({
        binds: nativeSliceUnits,
        comptimeBody: sliceUnitsHere,
        thread: "any",
        requires: "nothing",
        fails: true,
        reenters: false,
    }),
    {
        text: native({ escapes: "no" }),
    },
);
export declare function sliceUnits(text: string, first: uint32, last: uint32): string;
attr(
    native({
        binds: nativeScalarText,
        comptimeBody: scalarTextHere,
        thread: "any",
        requires: "nothing",
        fails: true,
        reenters: false,
    }),
);
export declare function scalarText(code: uint32): string;

// Leave the trailing NUL and the interior-NUL check to CString.
export function cString(value: string): CString {
    return new CString([...str.as_bytes(value)]);
}

export function decodeUtf8(bytes: Slice<uint8>, reason: string): string {
    try {
        return from_utf8(bytes);
    } catch {
        throw new Error(reason);
    }
}

// These functions execute only when the compiler evaluates a paired call.
function widthHere(code: uint32): uint32 {
    return code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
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
