import { Id } from "../base/id.js";
import type { uint32 } from "../platform/core.js";
import { unitLength } from "../platform/strings.js";
import { SourceText } from "../platform/text.js";
import { appendText, createText, finishText } from "../platform/unicode.js";
import { ModuleKey, SourcePaths, UnitSource } from "../source/project.js";

// The only name of the language with a declaration in Tsonic.
export const indexedName = "Indexed";

// Behind the interface are two functions for each type of the language that implements it, in the order of the functions of
// the interface. The first input says for which type.
function content(): string {
    let text = createText();
    appendText(text, "export interface Indexed<T> {\n");
    appendText(text, "    count(): uint32;\n");
    appendText(text, "    at(position: uint32): borrow<T, this>;\n");
    appendText(text, "}\n");
    appendText(text, "function countOfArray<T, N extends comptime<uint32>>(source: T[N]): uint32 { return N; }\n");
    appendText(text, "function atOfArray<T, N extends comptime<uint32>>(source: T[N], position: uint32): borrow<T, source> { return source[position]; }\n");
    appendText(text, "function countOfList<T>(source: T[]): uint32 { return source.count; }\n");
    appendText(text, "function atOfList<T>(source: T[], position: uint32): borrow<T, source> { return source[position]; }\n");
    appendText(text, "function countOfSlice<T>(source: Slice<T>): uint32 { return source.count; }\n");
    appendText(text, "function atOfSlice<T>(source: Slice<T>, position: uint32): borrow<T, source> { return source[position]; }\n");
    return finishText(text);
}

// `position` is that of a module that the project does not have. The text is ASCII.
export function languageModule(position: uint32): UnitSource {
    const text = content();
    return new UnitSource(new Id<ModuleKey>(position), new ModuleKey("", ""), new SourcePaths("", ""),
        new SourceText(text, unitLength(text)), null);
}
