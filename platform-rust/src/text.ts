import { str } from "std::primitive";
import { from_utf8 } from "std::str";
import { CString } from "std::ffi";

// Offsets count native units. An interior offset or the end has no scalar.
export declare function unitLength(text: string): uint32;
export declare function scalarAt(text: string, offset: uint32): uint32 | null;
export declare function sliceUnits(text: string, first: uint32, last: uint32): string;
export declare function scalarText(code: uint32): string;

// Leave the trailing NUL and the interior-NUL check to CString.
export function cString(value: string): CString {
    return new CString([...str.as_bytes(value)]);
}

export function decodeUtf8(bytes: Slice<uint8>, reason: string): string {
    try { return from_utf8(bytes); }
    catch { throw new Error(reason); }
}
