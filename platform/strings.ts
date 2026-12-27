// Units and characters of a text. A unit is a byte here.
export declare function validLabel(text: string): boolean;
export declare function unitLength(text: string): uint32;
export declare function scalarAt(text: string, offset: uint32): uint32 | null;
export declare function sliceUnits(text: string, start: uint32, end: uint32): string | null;
export declare function startsAt(text: string, start: uint32, expected: string): boolean;
export declare function findUnits(text: string, part: string, start: uint32): uint32 | null;
export declare function lastUnits(text: string, part: string): uint32 | null;
