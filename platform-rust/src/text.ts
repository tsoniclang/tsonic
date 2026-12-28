import {
    unit_length as nativeUnitLength,
    scalar_at as nativeScalarAt,
    slice_units as nativeSliceUnits,
    scalar_text as nativeScalarText
} from "./native/text.rs";
import { attr, native } from "lang:attributes";
// Offsets count native units. An interior offset or the end has no scalar.
attr(native({ binds: nativeUnitLength }));
export declare function unitLength(text: string): uint32;
attr(native({ binds: nativeScalarAt }));
export declare function scalarAt(text: string, offset: uint32): uint32 | null;
attr(native({ binds: nativeSliceUnits }));
export declare function sliceUnits(text: string, first: uint32, last: uint32): string;
attr(native({ binds: nativeScalarText }));
export declare function scalarText(code: uint32): string;
