export { encodeURIComponent, decodeURIComponent } from "./uri/component";

declare function nativeEncodeURI(text: string): string;
declare function nativeDecodeURI(text: string): string;
declare function nativeEscape(text: string): string;
declare function nativeUnescape(text: string): string;

export function encodeURI(text: string): string {
    return nativeEncodeURI(text);
}

export function decodeURI(text: string): string {
    return nativeDecodeURI(text);
}

export function escape(text: string): string {
    return nativeEscape(text);
}

export function unescape(text: string): string {
    return nativeUnescape(text);
}
