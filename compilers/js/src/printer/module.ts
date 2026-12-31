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
    out.text(" } from ");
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

function printItem(code: mut<Code>, tree: Tree, item: ModuleItem, first: boolean, last: boolean): void {
    code.out.mark(0, null);
    if (is<NamedDeprecation>(item)) {
        return deprecation(code.out, item.name, item.message);
    }
    if (is<ClassItem>(item)) {
        return code.classItem(item);
    }
    if (is<FunctionItem>(item)) {
        comments(code.out, tree, classNote, item.binding.position, false);
        code.note(item.binding, true);
        if (item.form.waits) {
            code.out.text("async ");
        }
        code.out.text(item.form.star ? "function* " : "function ");
        code.name(item.binding);
        return code.routine(item.routine);
    }
    if (is<ConstantItem>(item)) {
        code.note(item.binding, true);
        return code.constant(item.binding, item.value);
    }
    if (is<Import>(item)) {
        code.out.text(first ? "import { " : ", ");
        renamed(code.out, item.name, code.names.of(item.binding));
        if (last) {
            source(code.out, item.specifier);
        }
        return;
    }
    if (is<Export>(item)) {
        code.out.text("export { ");
        renamed(code.out, code.names.of(item.binding), item.name);
        return code.out.text(" };");
    }
    if (is<Reexport>(item)) {
        code.out.text("export { ");
        renamed(code.out, item.name, item.exported);
        return source(code.out, item.specifier);
    }
}

function declareItem(code: mut<Code>, item: ModuleItem): void {
    if (is<ClassItem>(item)) {
        code.declare(item.maker.binding);
    } else if (is<FunctionItem>(item)) {
        code.declare(item.binding);
    } else if (is<ConstantItem>(item)) {
        code.declare(item.binding);
    } else if (is<Import>(item)) {
        code.declare(item.binding);
    }
}

function beside(tree: Tree, at: uint32, specifier: string): boolean {
    const other = tree.items.row(at);
    return is<Import>(other) && other.specifier === specifier;
}

export function printModule(tree: Tree): PrintedModule {
    let code = new Code(tree);
    const count = tree.items.count();
    for (let position: uint32 = 0; position < count; position += 1) {
        declareItem(code, tree.items.row(position));
    }
    code.assign(0);
    for (let position: uint32 = 0; position < count; position += 1) {
        const item = tree.items.row(position);
        if (position !== 0 && is<FunctionItem | ClassItem>(item)) {
            code.out.line();
        }
        const first = !is<Import>(item) || position === 0 || !beside(tree, position - 1, item.specifier);
        const last = !is<Import>(item) || position + 1 === count || !beside(tree, position + 1, item.specifier);
        printItem(code, tree, item, first, last);
        if (last) {
            code.out.line();
        }
    }
    const text = code.out.finish();
    const mappings = code.out.mappings();
    return new PrintedModule(text, mappings, code.out.paths());
}
