import { Id } from "../../base/identity/id.js";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { unitLength } from "../../platform/strings.js";
import { SourceText } from "../../platform/text.js";
import { appendText, createText, finishText, type TextPieces } from "../../platform/unicode.js";
import { Item, ItemPlace, itemWhole } from "../../source/items.js";
import { AnyThread, Fails, Requires, Statement, subjectWhole } from "../../source/facts.js";
import { ModuleKey, SourcePaths, UnitSource } from "../../source/project.js";
import { externalOperation, Routine } from "../../syntax/nodes/declaration.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { ParsedFile } from "../../syntax/events/file.js";
import { appendAst, appendAstNames } from "./ast-source.js";
import { type CoreCatalog, taskAlias } from "./core.js";

export const indexedName = "Indexed";
export const codeName = "code";

// Behind the interface are two functions for each type of the language that implements it, in the order of the functions of
// the interface. The first input says for which type. Nothing else can stand behind it.
function appendIndexed(text: mut<TextPieces>): void {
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
}

// The parts of the source of the language that a name of a project can lead to. A part without a name is left out.
export class LanguageParts implements ImplicitlyCopyable {
    readonly indexed: boolean;
    readonly ast: boolean;

    constructor(indexed: boolean, ast: boolean) {
        this.indexed = indexed;
        this.ast = ast;
    }

    empty(): boolean { return !this.indexed && !this.ast; }

    names(): List<string> {
        let names = createList<string>();
        if (this.ast) appendAstNames(names);
        if (this.indexed) appendRow(names, indexedName);
        return move(names);
    }

    text(): string {
        let text = createText();
        if (this.ast) appendAst(text);
        if (this.indexed) appendIndexed(text);
        return finishText(text);
    }
}

// Whether a file has one of the words. The resolver decides whether a name leads there.
function mentions(files: List<ParsedFile>, names: List<string>): boolean {
    for (let position: uint32 = 0; position < rowCount(files); position += 1) {
        const file: borrow<ParsedFile> = rowAt(files, position);
        for (let name: uint32 = 0; name < rowCount(names); name += 1) {
            if (file.rows.words.lookup(rowAt(names, name)) !== null) return true;
        }
    }
    return false;
}

// A text of `code` can use both parts, and no file has its words.
export function mentionedParts(files: List<ParsedFile>): LanguageParts {
    let making = createList<string>();
    appendRow(making, codeName);
    if (mentions(files, making)) return new LanguageParts(true, true);
    return new LanguageParts(mentions(files, new LanguageParts(true, false).names()), mentions(files, new LanguageParts(false, true).names()));
}

// `position` is that of a module that the project does not have. The text is ASCII.
export function languageModule(parts: LanguageParts, position: uint32): UnitSource {
    const text = parts.text();
    return new UnitSource(new Id<ModuleKey>(position), new ModuleKey("", "", 0), new SourcePaths("", "", ""),
        new SourceText(text, unitLength(text)), null);
}

export const defaultImports = "lang:defaults";

function included(specifier: string, home: string, name: string): boolean {
    if (home === "") return false;
    if (specifier === "lang:all" || specifier === home) return true;
    if (specifier !== defaultImports || name === "bfloat16") return false;
    return home === "lang:numbers" || home === "lang:ownership" || home === "lang:basics"
        || home === "lang:collections" || home === "lang:sharing";
}

// Use ordinary export lists so a namespace, a star and an explicit binding see exactly the same facets.
export function catalogModule(core: CoreCatalog, specifier: string, position: uint32): UnitSource | null {
    let names = createList<string>();
    for (let i: uint32 = 0; i < core.count(); i += 1) {
        const row = core.at(i);
        if (!included(specifier, row.home, row.name) || row.isQuotedAccess()) continue;
        appendRow(names, row.name);
        if (row.name === "Task") appendRow(names, taskAlias);
    }
    if (included(specifier, "lang:ast", "ast")) appendAstNames(names);
    if (included(specifier, "lang:sequences", indexedName)) appendRow(names, indexedName);
    if (rowCount(names) === 0) return null;
    let pieces = createText();
    appendText(pieces, "export { ");
    for (let word: uint32 = 0; word < rowCount(names); word += 1) {
        if (word !== 0) appendText(pieces, ", ");
        appendText(pieces, rowAt(names, word));
    }
    appendText(pieces, " };");
    const text = finishText(pieces);
    return new UnitSource(new Id<ModuleKey>(position), new ModuleKey("", specifier, 0), new SourcePaths("", "", ""),
        new SourceText(text, unitLength(text)), null);
}

// The functions of the language without a body are answered while the compiler runs. They need nothing, never fail and can be
// called on every thread.
export function stateLanguage(syntax: mut<Syntax>): void {
    const file = syntax.language();
    if (file === null) return;
    const position = syntax.items.count();
    let stated = false;
    for (let index = syntax.firstDefinition(file); index < syntax.definitionCount(); index += 1) {
        const node = syntax.definition(index);
        const data = syntax.production(node);
        if (!is<Routine>(data) || !externalOperation(data)) continue;
        if (!stated) {
            let item = new Item("", new ModuleKey("", "", 0), "ast", "ast", new ItemPlace(null, itemWhole));
            item.state(new Statement(subjectWhole, 0, new Fails("fails", false)));
            item.state(new Statement(subjectWhole, 0, new Requires(null)));
            item.state(new Statement(subjectWhole, 0, new AnyThread()));
            syntax.items.add(move(item));
            stated = true;
        }
        syntax.items.place(node.position, position);
    }
}
