// Offsets count native units. An interior offset or the end has no scalar.
export declare function unitLength(text: string): uint32;
export declare function scalarAt(text: string, offset: uint32): uint32 | null;
export declare function sliceUnits(text: string, first: uint32, last: uint32): string;
export declare function scalarText(code: uint32): string;
