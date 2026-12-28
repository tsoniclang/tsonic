export declare function byteLengthText(text: string, encoding: string): number;
export declare function encodeText(text: string, encoding: string): Uint8Array;
export declare function transcodeBytes(source: Uint8Array, from: string, to: string): Uint8Array;
export declare function isAsciiBytes(data: Uint8Array): boolean;
export declare function isUtf8Bytes(data: Uint8Array): boolean;
export declare function maxLengthNative(): string;
export declare function stringMaxLengthNative(): number;
