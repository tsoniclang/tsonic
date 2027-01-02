import type { Id } from "@base/identity/id";
import { TextIndex } from "@base/text/text-index";
import { createList, appendRow, editRow, rowAt, rowCount, type List } from "@platform/list";
import type { Binding } from "../tree/binding.js";
import { appendText, createText, finishText } from "@platform/unicode";
import { findUnits, sliceUnits, unitLength } from "@platform/strings";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { AliasItem, ConstantItem, FunctionItem, Import, StructItem, TraitItem, type Item } from "../tree/item.js";
import { Deprecation } from "../tree/routine.js";
import { choiceStrength } from "../tree/precedence.js";
import type { Tree } from "../tree/tree.js";
import { associatedTypes } from "./struct.js";
import { Code } from "./code.js";
import { identifier } from "./words.js";
import { Writer } from "./writer.js";

// The parts between the points can be any names.
function path(out: mut<Writer>, module: string): void {
    let start: uint32 = 0;
    while (true) {
        const end = findUnits(module, ".", start);
        const part = sliceUnits(module, start, end === null ? unitLength(module) : end);
        if (part === null) {
            throw new Error("Split a character of the output");
        }
        identifier(out, part);
        if (end === null) {
            return;
        }
        out.text(".");
        start = end + 1;
    }
}

class Imported {
    readonly name: string;
    readonly local: string;
    constructor(name: string, local: string) {
        this.name = name;
        this.local = local;
    }
}

class Imports {
    private paths: TextIndex;
    private groups: List<List<Imported>>;

    constructor() {
        this.paths = new TextIndex(0xffff_fff0);
        this.groups = createList<List<Imported>>();
    }

    add(this: mut<Imports>, module: string, name: string, local: string): void {
        const id = this.paths.intern(module);
        if (id === null) {
            throw new Error("Too many imported modules");
        }
        if (id === rowCount(this.groups)) {
            appendRow(this.groups, createList<Imported>());
        }
        appendRow(editRow(this.groups, id), new Imported(name, local));
    }

    write(out: mut<Writer>): void {
        for (let i: uint32 = 0; i < this.paths.count(); i += 1) {
            group(out, this.paths.key(i), rowAt(this.groups, i));
        }
    }
}

function group(out: mut<Writer>, module: string, names: List<Imported>): void {
    out.text("from ");
    path(out, module);
    out.text(" import ");
    let width: uint32 = 13 + unitLength(module);
    for (let i: uint32 = 0; i < rowCount(names); i += 1) {
        const part = rowAt(names, i);
        width += unitLength(part.name);
        if (part.name !== part.local) {
            width += 4 + unitLength(part.local);
        }
        if (i !== 0) {
            width += 2;
        }
    }
    const wrap = width > 110 && rowCount(names) > 1;
    if (wrap) {
        out.text("(\n    ");
    }
    for (let i: uint32 = 0; i < rowCount(names); i += 1) {
        const part = rowAt(names, i);
        if (i !== 0) {
            out.text(wrap ? ",\n    " : ", ");
        }
        identifier(out, part.name);
        if (part.name !== part.local) {
            out.text(" as ");
            identifier(out, part.local);
        }
    }
    if (wrap) {
        out.text(",\n)");
    }
    out.text("\n");
}

function printItem(code: mut<Code>, tree: Tree, item: Item): void {
    if (is<Deprecation>(item)) {
        return code.notice(item);
    }
    if (is<Import>(item)) {
        return;
    }
    const binding = declaredBinding(item);
    if (binding !== null) {
        code.text.out.before(tree.declarations.at(binding, false));
    }
    if (is<TraitItem>(item)) {
        code.text.out.text("trait ");
        code.name(item.binding);
        code.text.out.text(":");
        code.text.out.depth += 1;
        associatedTypes(code.text, item.associated, true);
        for (let i: uint32 = 0; i < item.methods.count; i += 1) {
            const method = tree.methods.at(tree.methods.item(item.methods, i));
            code.text.out.line();
            if (method.unbound) {
                code.text.out.text("@staticmethod");
                code.text.out.line();
            }
            code.text.out.text("def ");
            identifier(code.text.out, method.name);
            const mark = code.text.names.enter();
            code.variables(method.variables, null);
            code.routine(method.routine, method, null, null);
            code.text.names.leave(mark);
        }
        code.text.out.depth -= 1;
    } else if (is<StructItem>(item)) {
        const mark = code.text.names.enter();
        code.structure(item);
        code.text.names.leave(mark);
    } else if (is<FunctionItem>(item)) {
        code.labels(item.routine);
        code.text.out.text("def ");
        code.name(item.binding);
        const mark = code.text.names.enter();
        code.variables(item.variables, null);
        code.routine(item.routine, null, null, item.binding);
        code.text.names.leave(mark);
    } else if (is<AliasItem>(item)) {
        code.text.out.text("comptime ");
        code.name(item.binding);
        code.text.out.text(" = ");
        code.name(item.target);
    } else {
        code.text.out.text("comptime ");
        code.name(item.binding);
        const mark = code.text.names.enter();
        code.variables(item.variables, null);
        code.text.out.text(": ");
        code.text.type(item.type);
        code.text.out.text(" = ");
        code.expression(item.value, choiceStrength);
        code.text.names.leave(mark);
        code.text.out.after(tree.declarations.at(item.binding, true));
    }
    code.text.out.text("\n");
}

// Printing the body records which hidden prelude names it actually uses.
function imports(code: Code, tree: Tree): string {
    let groups = new Imports();
    for (let position: uint32 = 0; position < code.text.names.hiddenCount(); position += 1) {
        const alias = code.text.names.hiddenAlias(position);
        if (alias !== null) {
            groups.add("std.prelude", code.text.names.hiddenName(position), alias);
        }
    }
    for (let i: uint32 = 0; i < tree.items.count(); i += 1) {
        const item = tree.items.row(i);
        if (is<Import>(item)) {
            groups.add(item.module, item.name, code.text.names.of(item.binding));
        }
    }
    let out = new Writer();
    groups.write(out);
    return out.finish();
}

function declaredBinding(item: Item): Id<Binding> | null {
    if (is<FunctionItem>(item)) {
        return item.binding;
    }
    if (is<AliasItem>(item)) {
        return item.binding;
    }
    if (is<ConstantItem>(item)) {
        return item.binding;
    }
    if (is<TraitItem>(item)) {
        return item.binding;
    }
    return is<StructItem>(item) ? item.binding : null;
}

// The names of the module itself come first, because other modules use them. Then nothing of the module changes them.
function declare(code: mut<Code>, tree: Tree): void {
    const count = tree.items.count();
    for (let pass: uint32 = 0; pass < 2; pass += 1) {
        for (let position: uint32 = 0; position < count; position += 1) {
            const item = tree.items.row(position);
            const binding = declaredBinding(item);
            if (
                binding !== null &&
                tree.bindings.at(binding).fixed === (pass === 0) &&
                !code.text.names.declared(binding)
            ) {
                code.declare(binding);
            }
        }
        if (pass === 1) {
            code.text.names.reserve(tree.bindings);
        }
        for (let position: uint32 = 0; position < count; position += 1) {
            const item = tree.items.row(position);
            if (is<Import>(item) && tree.bindings.at(item.binding).fixed === (pass === 0)) {
                code.text.names.imported(item, tree);
            }
        }
    }
}

export function printModule(tree: Tree): string {
    let code = new Code(tree);
    declare(code, tree);
    const count = tree.items.count();
    let written = false;
    let separate = false;
    for (let position: uint32 = 0; position < count; position += 1) {
        const item = tree.items.row(position);
        if (is<Import>(item)) {
            continue;
        }
        const block = is<StructItem>(item) || is<TraitItem>(item) || is<FunctionItem>(item);
        if (written && (block || separate)) {
            code.text.out.text("\n");
        }
        printItem(code, tree, item);
        written = true;
        separate = block;
    }
    let text = createText();
    const header = imports(code, tree);
    appendText(text, header);
    if (header !== "" && written) {
        appendText(text, "\n");
    }
    appendText(text, code.text.out.finish());
    return finishText(text);
}
