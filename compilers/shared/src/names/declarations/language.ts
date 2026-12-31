import { None } from "../../source/conditions.js";
import { Id } from "../../base/identity/id.js";
import { type borrow, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { unitLength } from "../../platform/strings.js";
import { SourceText } from "../../platform/text.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import { Item, ItemPlace, itemWhole } from "../../source/items.js";
import { AnyThread, Fails, Requires, Statement, subjectWhole } from "../../source/facts.js";
import { ModuleKey, SourcePaths, UnitSource } from "../../source/project.js";
import { externalOperation, Routine } from "../../syntax/nodes/declaration.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { ParsedFile } from "../../syntax/events/file.js";
import type { CoreCatalog } from "./core.js";

export const codeName = "code";
export const astName = "ast";

// Whether a file has one of the words. The resolver decides whether a name leads there.
function mentions(files: List<ParsedFile>, names: List<string>): boolean {
    for (let position: uint32 = 0; position < rowCount(files); position += 1) {
        const file: borrow<ParsedFile> = rowAt(files, position);
        for (let name: uint32 = 0; name < rowCount(names); name += 1) {
            if (file.rows.words.lookup(rowAt(names, name)) !== null) {
                return true;
            }
        }
    }
    return false;
}

// Quoted code can name AST declarations absent from the surrounding source.
export function needsAst(files: List<ParsedFile>): boolean {
    let names = createList<string>();
    appendRow(names, codeName);
    appendRow(names, "where");
    appendRow(names, astName);
    return mentions(files, names);
}

export function languageModule(position: uint32): UnitSource {
    // Only the overloads belong to the language. Their named types are bound at the request.
    const text =
        "export declare function ast<T>(): TypeAst;\nexport declare function ast(reference: TypeReference): TypeAst;\n";
    return new UnitSource(
        new Id<ModuleKey>(position),
        new ModuleKey("", "", 0),
        new SourcePaths("", "", ""),
        new SourceText(text, unitLength(text)),
        null,
    );
}

export const defaultImports = "lang:defaults";

export function included(specifier: string, home: string, name: string): boolean {
    if (home === "") {
        return false;
    }
    if (specifier === "lang:all" || specifier === home) {
        return true;
    }
    if (specifier !== defaultImports || name === "bfloat16") {
        return false;
    }
    return (
        home === "lang:numbers" || home === "lang:ownership" || home === "lang:basics" || home === "lang:collections"
    );
}

// Use ordinary export lists so a namespace, a star and an explicit binding see exactly the same facets.
export function catalogModule(core: CoreCatalog, specifier: string, position: uint32): UnitSource | null {
    let names = createList<string>();
    for (let i: uint32 = 0; i < core.count(); i += 1) {
        const row = core.at(i);
        if (!included(specifier, row.home, row.name) || row.isQuotedAccess()) {
            continue;
        }
        appendRow(names, row.name);
    }
    if (included(specifier, "lang:ast", astName)) {
        appendRow(names, astName);
    }
    if (rowCount(names) === 0) {
        return null;
    }
    let pieces = createText();
    appendText(pieces, "export { ");
    for (let word: uint32 = 0; word < rowCount(names); word += 1) {
        if (word !== 0) {
            appendText(pieces, ", ");
        }
        appendText(pieces, rowAt(names, word));
    }
    appendText(pieces, " };\n");
    if (specifier === "lang:capabilities") {
        appendText(pieces, 'import { operators } from "lang:arithmetic";\n');
        appendText(
            pieces,
            "export interface Add<R = this, out Out = this> {\n    [operators.add](left: this, right: R): Out;\n}\n",
        );
        appendText(
            pieces,
            "export interface Subtract<R = this, out Out = this> {\n    [operators.subtract](left: this, right: R): Out;\n}\n",
        );
        appendText(
            pieces,
            "export interface Multiply<R = this, out Out = this> {\n    [operators.multiply](left: this, right: R): Out;\n}\n",
        );
        appendText(
            pieces,
            "export interface Divide<R = this, out Out = this> {\n    [operators.divide](left: this, right: R): Out;\n}\n",
        );
        appendText(
            pieces,
            "export interface Remainder<R = this, out Out = this> {\n    [operators.remainder](left: this, right: R): Out;\n}\n",
        );
    } else if (specifier === "lang:all") {
        appendText(pieces, 'export { Add, Subtract, Multiply, Divide, Remainder } from "lang:capabilities";\n');
    }
    const text = finishText(pieces);
    return new UnitSource(
        new Id<ModuleKey>(position),
        new ModuleKey("", specifier, 0),
        new SourcePaths("", "", ""),
        new SourceText(text, unitLength(text)),
        null,
    );
}

// The functions of the language without a body are answered while the compiler runs. They need nothing, never fail and can be
// called on every thread.
export function stateLanguage(syntax: mut<Syntax>): void {
    const file = syntax.language();
    if (file === null) {
        return;
    }
    const position = syntax.items.count();
    let stated = false;
    for (let index = syntax.firstDefinition(file); index < syntax.definitionCount(); index += 1) {
        const node = syntax.definition(index);
        const data = syntax.production(node);
        if (!is<Routine>(data) || !externalOperation(data)) {
            continue;
        }
        if (!stated) {
            let item = new Item("", new ModuleKey("", "", 0), astName, astName, new ItemPlace(null, itemWhole));
            item.state(new Statement(subjectWhole, 0, new Fails("fails", false)));
            item.state(new Statement(subjectWhole, 0, new Requires(new None())));
            item.state(new Statement(subjectWhole, 0, new AnyThread()));
            syntax.items.add(move(item));
            stated = true;
        }
        syntax.items.place(node.position, position);
    }
}
