import {
    unitLength as HostUnitLength,
    scalarAt as HostScalarAt,
    sliceUnits as HostSliceUnits,
    scalarText as HostScalarText,
} from "./native/text.js";
import { attr, native } from "lang:attributes";
// Offsets count native units. An interior offset or the end has no scalar.
attr(native({ binds: HostUnitLength, thread: "any", requires: "nothing", fails: false, reenters: false }));
export declare function unitLength(text: string): uint32;
attr(native({ binds: HostScalarAt, thread: "any", requires: "nothing", fails: false, reenters: false }));
export declare function scalarAt(text: string, offset: uint32): uint32 | null;
attr(native({ binds: HostSliceUnits, thread: "any", requires: "nothing", fails: true, reenters: false }));
export declare function sliceUnits(text: string, first: uint32, last: uint32): string;
attr(native({ binds: HostScalarText, thread: "any", requires: "nothing", fails: true, reenters: false }));
export declare function scalarText(code: uint32): string;
