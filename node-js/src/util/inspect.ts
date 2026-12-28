import type { ResolvedOptions } from "./options";

export declare function inspectText(value: string, options: ResolvedOptions): string;
export declare function inspectBytes(value: Slice<uint8>, options: ResolvedOptions): string;
export declare function inspectNumbers(value: Slice<float64>, options: ResolvedOptions): string;
export declare function inspectNumber(value: float64, separator: boolean): string;
export declare function numericField(text: string, spec: uint32): float64;
