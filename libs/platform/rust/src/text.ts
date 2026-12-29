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
attr(native({ binds: nativeUnitLength, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    text: native({ escapes: "no" }),
});
export declare function unitLength(text: string): uint32;
attr(native({ binds: nativeScalarAt, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    text: native({ escapes: "no" }),
});
export declare function scalarAt(text: string, offset: uint32): uint32 | null;
attr(native({ binds: nativeSliceUnits, thread: "any", requires: "nothing", fails: true, reenters: false }), {
    text: native({ escapes: "no" }),
});
export declare function sliceUnits(text: string, first: uint32, last: uint32): string;
attr(native({ binds: nativeScalarText, thread: "any", requires: "nothing", fails: true, reenters: false }));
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
