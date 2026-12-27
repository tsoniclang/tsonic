export declare function unitCount(text: string): uint32;

// ASCII, end (128), or width in native units added to 128 (BMP) or 132 (supplementary).
export declare function unit(text: string, offset: uint32): uint32;
export declare function part(text: string, start: uint32, end: uint32): string;
export declare function plainEnd(text: string, offset: uint32): uint32;
export declare function same(a: string, first: uint32, b: string, second: uint32, length: uint32): boolean;
export declare function starts(text: string, offset: uint32, prefix: string): boolean;
