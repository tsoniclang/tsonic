import { width16 } from "../text/utf16";
import { Copy } from "lang:capabilities";

export class PatternMistake implements Copy {
    readonly start: uint32;
    readonly end: uint32;
    readonly reason: string;

    constructor(start: uint32, end: uint32, reason: string) {
        this.start = start;
        this.end = end;
        this.reason = reason;
    }
}

function refusal(scalar: uint32): string {
    if (scalar === 0x69 || scalar === 0x6d || scalar === 0x73) {
        return "This flag stands twice";
    }
    if (scalar === 0x67) {
        return "There is no flag g. Use findAll or replaceAll";
    }
    if (scalar === 0x79) {
        return "There is no flag y. Use find with a position";
    }
    if (scalar === 0x64) {
        return "There is no flag d. A match always has its positions";
    }
    if (scalar === 0x75) {
        return "There is no flag u, because it is always on";
    }
    if (scalar === 0x76) {
        return "There is no flag v, because it changes the meaning of sets";
    }
    return "The flags are i, m and s";
}

export type Options = { ignoreCase: boolean; multiline: boolean; dotAll: boolean };

export function readFlags(text: string): PatternMistake | Options {
    let ignoresCase = false;
    let everyLine = false;
    let dotAll = false;
    let offset: uint32 = 0;
    for (const c of text) {
        const scalar = c.code;
        if (scalar === 0x69 && !ignoresCase) {
            ignoresCase = true;
        } else if (scalar === 0x6d && !everyLine) {
            everyLine = true;
        } else if (scalar === 0x73 && !dotAll) {
            dotAll = true;
        } else {
            return new PatternMistake(offset, offset + width16(scalar), refusal(scalar));
        }
        offset += 1;
    }
    return { ignoreCase: ignoresCase, multiline: everyLine, dotAll: dotAll };
}
