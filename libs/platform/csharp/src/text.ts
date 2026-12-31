import { Text } from "./native/Text.cs";
import { attr, native } from "lang:attributes";

// Offsets count native units. An interior offset or the end has no scalar.
attr(native({ binds: Text.unitLength, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    text: native({ escapes: "no" }),
});
export declare function unitLength(text: string): uint32;
attr(native({ binds: Text.utf8Length, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    text: native({ escapes: "no" }),
});
export declare function utf8Length(text: string): uint32;
attr(native({ binds: Text.scalarAt, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    text: native({ escapes: "no" }),
    offset: native({ escapes: "no" }),
});
export declare function scalarAt(text: string, offset: uint32): uint32 | null;
attr(native({ binds: Text.compareScalars, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    left: native({ escapes: "no" }),
    right: native({ escapes: "no" }),
});
export declare function compareScalars(left: string, right: string): int32;
attr(native({ binds: Text.findUnit, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    text: native({ escapes: "no" }),
    part: native({ escapes: "no" }),
    from: native({ escapes: "no" }),
});
export declare function findUnit(text: string, part: string, from: uint32): uint32 | null;
attr(native({ binds: Text.sliceUnits, thread: "any", requires: "nothing", fails: true, reenters: false }), {
    text: native({ escapes: "no" }),
    first: native({ escapes: "no" }),
    last: native({ escapes: "no" }),
});
export declare function sliceUnits(text: string, first: uint32, last: uint32): string;
attr(native({ binds: Text.scalarText, thread: "any", requires: "nothing", fails: true, reenters: false }), {
    code: native({ escapes: "no" }),
});
export declare function scalarText(code: uint32): string;
