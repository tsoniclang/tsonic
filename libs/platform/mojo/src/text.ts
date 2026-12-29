import { attr, native } from "lang:attributes";
import { unit_length, scalar_at, slice_units, scalar_text } from "./native/text.mojo";

// Offsets count native units. An interior offset or the end has no scalar.
attr(native({ binds: unit_length, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    text: native({ escapes: "no" }),
});
export declare function unitLength(text: string): uint32;
attr(native({ binds: scalar_at, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    text: native({ escapes: "no" }),
});
export declare function scalarAt(text: string, offset: uint32): uint32 | null;
attr(native({ binds: slice_units, thread: "any", requires: "nothing", fails: true, reenters: false }), {
    text: native({ escapes: "no" }),
});
export declare function sliceUnits(text: string, first: uint32, last: uint32): string;
attr(native({ binds: scalar_text, thread: "any", requires: "nothing", fails: true, reenters: false }));
export declare function scalarText(code: uint32): string;
