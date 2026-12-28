export interface HostResolvedOptions {
    colors: boolean | null;
    depth: number | null;
    showHidden: boolean | null;
    compact: boolean | null;
    breakLength: number | null;
    maxArrayLength: number | null;
    maxStringLength: number | null;
    sorted: boolean | null;
    getters: boolean | null;
    numericSeparator: boolean | null;
}

export declare function inspectText(value: string, options: HostResolvedOptions): string;
export declare function inspectBytes(value: Uint8Array, options: HostResolvedOptions): string;
export declare function inspectNumbers(value: number[], options: HostResolvedOptions): string;
export declare function inspectNumber(value: number, separator: boolean): string;
export declare function numericField(text: string, spec: number): number;
