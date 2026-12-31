import type { Id } from "@base/identity/id";
import type { Binding } from "../tree/binding.js";
import { appendText, createText, finishText } from "@platform/unicode";
import { findUnits, sliceUnits, unitLength } from "@platform/strings";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { AliasItem, ConstantItem, FunctionItem, Import, StructItem, type Item } from "../tree/item.js";
import { Deprecation } from "../tree/routine.js";
import { choiceStrength } from "../tree/precedence.js";
import type { Tree } from "../tree/tree.js";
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

function link(out: mut<Writer>, module: string, name: string, own: string): void {
    out.text("from ");
    path(out, module);
    out.text(" import ");
    identifier(out, name);
    if (name !== own) {
        out.text(" as ");
        identifier(out, own);
    }
    out.text("\n");
}

function printItem(code: mut<Code>, tree: Tree, item: Item): void {
    if (is<Deprecation>(item)) {
        return code.notice(item);
    }
    if (is<Import>(item)) {
        return link(code.text.out, item.module, item.name, code.text.names.of(item.binding));
    }
    if (is<StructItem>(item) || is<FunctionItem>(item)) {
        code.text.out.text("\n\n");
    }
    const binding = declaredBinding(item);
    if (binding !== null) {
        code.text.out.before(tree.declarations.at(binding, false));
    }
    if (is<StructItem>(item)) {
        code.structure(item);
    } else if (is<FunctionItem>(item)) {
        code.labels(item.routine);
        code.text.out.text("def ");
        code.name(item.binding);
        code.routine(item.routine, null, null, item.binding);
    } else if (is<AliasItem>(item)) {
        code.text.out.text("comptime ");
        code.name(item.binding);
        code.text.out.text(" = ");
        code.name(item.target);
    } else {
        code.text.out.text("comptime ");
        code.name(item.binding);
        code.text.out.text(": ");
        code.text.type(item.type);
        code.text.out.text(" = ");
        code.expression(item.value, choiceStrength);
        code.text.out.after(tree.declarations.at(item.binding, true));
    }
    code.text.out.text("\n");
}

// The names of Mojo that the module hides are imported under another name. Only the finished text says which ones it needs.
function hidden(code: Code): string {
    let out = new Writer();
    for (let position: uint32 = 0; position < code.text.names.hiddenCount(); position += 1) {
        const alias = code.text.names.hiddenAlias(position);
        if (alias !== null) {
            link(out, "std.prelude", code.text.names.hiddenName(position), alias);
        }
    }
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
    }
    code.text.names.reserve(tree.bindings);
    for (let position: uint32 = 0; position < count; position += 1) {
        const item = tree.items.row(position);
        if (is<Import>(item)) {
            code.declare(item.binding);
        }
    }
}

export function printModule(tree: Tree): string {
    let code = new Code(tree);
    declare(code, tree);
    const count = tree.items.count();
    let linked = false;
    for (let position: uint32 = 0; position < count; position += 1) {
        const item = tree.items.row(position);
        // An empty line ends the imports.
        if (linked && is<ConstantItem>(item)) {
            code.text.out.text("\n");
        }
        linked = is<Import>(item);
        printItem(code, tree, item);
    }
    let text = createText();
    appendText(text, hidden(code));
    appendText(text, code.text.out.finish());
    return finishText(text);
}
