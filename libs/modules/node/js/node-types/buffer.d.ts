export class Buffer {
    private constructor();
    static byteLength(text: string, encoding: string): number;
    static from(text: string, encoding: string): Uint8Array;
}
export function isAscii(data: Uint8Array): boolean;
export function isUtf8(data: Uint8Array): boolean;
export const constants: { readonly MAX_STRING_LENGTH: number };
