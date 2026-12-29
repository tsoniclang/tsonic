import {
    encodeURI as encode,
    decodeURI as decode,
    escape as escapeText,
    unescape as unescapeText,
} from "common:text/uri";
export { encodeURIComponent, decodeURIComponent } from "./uri/component";

export function encodeURI(text: string): string {
    return encode(text);
}
export function decodeURI(text: string): string {
    return decode(text);
}
export function escape(text: string): string {
    return escapeText(text);
}
export function unescape(text: string): string {
    return unescapeText(text);
}
