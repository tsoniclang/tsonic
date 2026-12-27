import { Failure } from "./fault.mjs";
import { readMistake, readPattern } from "./reader.mjs";

// The reader of the language decides whether the pattern is right, and not the engine, which can know more or less.
export function createPattern(text, flags) {
    const mistake = readPattern(text) ?? (flags === null ? null : readMistake(flags));
    if (mistake !== null) throw new Failure(mistake.reason);
    return new RegExp(text === "" ? "(?:)" : text, "dg" + (flags ?? "") + "u");
}
