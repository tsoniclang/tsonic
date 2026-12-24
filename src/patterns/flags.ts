import type { uint32 } from "../platform/core.js";
import { scalarAt } from "../platform/strings.js";
import { unitWidth } from "../platform/text.js";
import { PatternFlags, PatternMistake } from "./pattern.js";

function refusal(scalar: uint32): string {
    if (scalar === 0x69 || scalar === 0x6d || scalar === 0x73) return "This flag stands twice";
    if (scalar === 0x67) return "There is no flag g. Use findAll or replaceAll";
    if (scalar === 0x79) return "There is no flag y. Use find with a position";
    if (scalar === 0x64) return "There is no flag d. A match always has its positions";
    if (scalar === 0x75) return "There is no flag u, because it is always on";
    if (scalar === 0x76) return "There is no flag v, because it changes the meaning of sets";
    return "The flags are i, m and s";
}

export function readFlags(text: string): PatternFlags | PatternMistake {
    let ignoresCase = false;
    let everyLine = false;
    let dotAll = false;
    let at: uint32 = 0;
    while (true) {
        const scalar = scalarAt(text, at);
        if (scalar === null) return new PatternFlags(ignoresCase, everyLine, dotAll);
        if (scalar === 0x69 && !ignoresCase) ignoresCase = true;
        else if (scalar === 0x6d && !everyLine) everyLine = true;
        else if (scalar === 0x73 && !dotAll) dotAll = true;
        else {
            return new PatternMistake(at, at + unitWidth(scalar), refusal(scalar));
        }
        at += 1;
    }
}
