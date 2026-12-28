export function applyStyle(names: string[], text: string): string;
export function environmentEntries(content: string): { name: string, value: string }[];
export interface NativeTextDecoder {
    readonly encoding: string;
    readonly fatal: boolean;
    readonly ignoreBOM: boolean;
    decode(input?: Uint8Array, options?: { stream?: boolean }): string;
}
export function nativeCreateTextDecoder(label: string, fatal: boolean, ignoreBOM: boolean): NativeTextDecoder;
export function nativeDecode(decoder: NativeTextDecoder): string;
export function nativeDecodeInput(decoder: NativeTextDecoder, input: Uint8Array, stream: boolean): string;
