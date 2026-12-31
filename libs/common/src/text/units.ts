// The portable form is used in evaluation. Its offsets are UTF-16 source units.
import { width16 } from "./utf16";
import { utf8Length as countUtf8 } from "./width";

export function utf8Length(text: string): uint32 {
    return countUtf8(text);
}

export function usesUtf16(): boolean {
    return true;
}

export function unitLength(text: string): uint32 {
    let size: uint32 = 0;
    for (const c of text) {
        size += width16(c.code);
    }
    return size;
}

export function scalarAt(text: string, offset: uint32): uint32 | null {
    let at: uint32 = 0;
    for (const c of text) {
        if (at === offset) {
            return c.code;
        }
        if (at > offset) {
            return null;
        }
        at += width16(c.code);
    }
    return null;
}

export function scalarText(code: uint32): string {
    return `${char(code)}`;
}

export function sliceUnits(text: string, first: uint32, last: uint32): string {
    let result = "";
    let at: uint32 = 0;
    for (const c of text) {
        if (at === last) {
            break;
        }
        if (at >= first) {
            result += `${c}`;
        }
        at += width16(c.code);
    }
    return result;
}
