import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { length16 } from "@platform/text";
import type { List } from "@platform/list";
import { move, type owned, is, type mut, type uint32 } from "@platform/core";
import {
    ClassItem,
    ConstantItem,
    Export,
    FunctionItem,
    Import,
    NamedDeprecation,
    Reexport,
    type ModuleItem,
} from "../tree/module.js";
import type { Tree } from "../tree/tree.js";
import { Code } from "./code.js";
import { classNote } from "../tree/mark.js";
import { comments, deprecation, memberName, quote } from "./words.js";
import type { Writer } from "./writer.js";

// Module names that are no identifiers are written as strings.
function linkName(out: mut<Writer>, name: string): void {
    if (memberName(name)) {
        out.text(name);
    } else {
        quote(out, name);
    }
}

function renamed(out: mut<Writer>, name: string, other: string): void {
    linkName(out, name);
    if (name === other) {
        return;
    }
    out.text(" as ");
    linkName(out, other);
}

function source(out: mut<Writer>, specifier: string): void {
    out.text(" from ");
    quote(out, specifier);
    out.text(";");
}

// A module as text, and the field `mappings` of its source map.
export class PrintedModule {
    sources: List<string> | null;
    readonly text: string;
    readonly mappings: string;

    constructor(text: string, mappings: string, sources: owned<List<string> | null>) {
        this.sources = move(sources);
        this.text = text;
        this.mappings = mappings;
    }
}

function printItem(code: mut<Code>, tree: Tree, item: ModuleItem, published: Uint32Vector): void {
    code.out.mark(0, null);
    if (is<NamedDeprecation>(item)) {
        return deprecation(code.out, item.name, item.message);
    }
    if (is<ClassItem>(item)) {
        comments(code.out, tree, classNote, item.maker.binding.position, false);
        if (published.at(item.maker.binding.position) === 2) {
            code.out.text("export ");
        }
        return code.classItem(item);
    }
    if (is<FunctionItem>(item)) {
        comments(code.out, tree, classNote, item.binding.position, false);
        code.note(item.binding, true);
        if (published.at(item.binding.position) === 2) {
            code.out.text("export ");
        }
        if (item.form.waits) {
            code.out.text("async ");
        }
        code.out.text(item.form.star ? "function* " : "function ");
        code.name(item.binding);
        return code.routine(item.routine);
    }
    if (is<ConstantItem>(item)) {
        code.note(item.binding, true);
        if (published.at(item.binding.position) === 2) {
            code.out.text("export ");
        }
        return code.constant(item.binding, item.value);
    }
    if (is<Export>(item)) {
        code.out.text("export { ");
        renamed(code.out, code.names.of(item.binding), item.name);
        return code.out.text(" };");
    }
    if (is<Reexport>(item)) {
        code.out.text("export { ");
        renamed(code.out, item.name, item.exported);
        code.out.text(" }");
        return source(code.out, item.specifier);
    }
}

// Only local declarations can carry an export prefix. Imports may be re-exported.
function declareItem(code: mut<Code>, item: ModuleItem, published: mut<Uint32Vector>): void {
    if (is<ClassItem>(item)) {
        code.declare(item.maker.binding);
        published.replace(item.maker.binding.position, 1);
    } else if (is<FunctionItem>(item)) {
        code.declare(item.binding);
        published.replace(item.binding.position, 1);
    } else if (is<ConstantItem>(item)) {
        code.declare(item.binding);
        published.replace(item.binding.position, 1);
    } else if (is<Import>(item)) {
        code.declare(item.binding);
    }
}

// Link groups by specifier in first-use order. Include aliases and the path in the line budget.
function imports(code: mut<Code>, tree: Tree, start: uint32, path: string): uint32 {
    let end = start;
    let width: uint32 = length16('import {  } from "";') + length16(path);
    while (end < tree.items.count()) {
        const item = tree.items.row(end);
        if (!is<Import>(item) || item.specifier !== path) {
            break;
        }
        const local = code.names.of(item.binding);
        if (end !== start) {
            width += 2;
        }
        width += length16(item.name);
        if (local !== item.name) {
            width += 4 + length16(local);
        }
        end += 1;
    }
    const wrapped = width > 120 && end > start + 1;
    code.out.mark(0, null);
    code.out.text("import ");
    if (wrapped) {
        code.out.open();
    } else {
        code.out.text("{ ");
    }
    for (let i = start; i < end; i += 1) {
        const item = tree.items.row(i);
        if (is<Import>(item)) {
            if (wrapped) {
                code.out.line();
            } else if (i !== start) {
                code.out.text(", ");
            }
            renamed(code.out, item.name, code.names.of(item.binding));
            if (wrapped) {
                code.out.text(",");
            }
        }
    }
    if (wrapped) {
        code.out.close();
    } else {
        code.out.text(" }");
    }
    source(code.out, path);
    return end;
}

export function printModule(tree: Tree): PrintedModule {
    let code = new Code(tree);
    const count = tree.items.count();
    let published = zeros(tree.bindings.count());
    for (let position: uint32 = 0; position < count; position += 1) {
        declareItem(code, tree.items.row(position), published);
    }
    code.assign(0);
    for (let position: uint32 = 0; position < count; position += 1) {
        const item = tree.items.row(position);
        if (
            is<Export>(item) &&
            published.at(item.binding.position) === 1 &&
            code.names.of(item.binding) === item.name
        ) {
            published.replace(item.binding.position, 2);
        }
    }
    for (let position: uint32 = 0; position < count; position += 1) {
        const item = tree.items.row(position);
        if (
            is<Export>(item) &&
            published.at(item.binding.position) === 2 &&
            code.names.of(item.binding) === item.name
        ) {
            continue;
        }
        if (position !== 0 && is<FunctionItem | ClassItem>(item)) {
            code.out.line();
        }
        if (is<Import>(item)) {
            position = imports(code, tree, position, item.specifier) - 1;
        } else {
            printItem(code, tree, item, published);
        }
        code.out.line();
    }
    const text = code.out.finish();
    const mappings = code.out.mappings();
    return new PrintedModule(text, mappings, code.out.paths());
}
