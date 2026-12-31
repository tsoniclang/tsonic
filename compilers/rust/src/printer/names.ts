import { appendRow } from "@platform/list";
import { Authored } from "./files.js";
import { findUnits, scalarAt, unitLength } from "@platform/strings";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import { numberText } from "./numbers.js";
import { quote } from "./words.js";
import { Literal } from "../tree/literal.js";
import { type Expression, type Global, TextValue, VariantPath } from "../tree/expression.js";
import type { Writer } from "./writer.js";
import type { Id } from "@base/identity/id";
import { concat, decimal } from "../platform/format.js";
import type { RoutineName } from "../tree/routine.js";
import type { Binding } from "../tree/binding.js";
import type { Tree } from "../tree/tree.js";

export function payloadVariant(tree: Tree, label: uint32, id: Id<Binding>): string | null {
    const index = tree.pendingVariants.lookup(label, id.position);
    return index === null ? null : concat(concat("Ts0Payload", decimal(label)), concat("::P", decimal(index)));
}

export function lifetimeName(number: uint32): string {
    if (number === 0) {
        return "'_";
    }
    if (number === 1) {
        return "'a";
    }
    if (number === 2) {
        return "'b";
    }
    if (number === 3) {
        return "'c";
    }
    return number === 4 ? "'d" : concat("'l", decimal(number));
}

export function declaredLifetimes(count: uint32): string {
    let result = "";
    for (let i: uint32 = 1; i <= count; i += 1) {
        result = concat(result, concat(i === 1 ? "<" : ", ", lifetimeName(i)));
    }
    return count === 0 ? "" : concat(result, ">");
}

export function lifetimeArguments(count: uint32, spelling: string): string {
    let result = "";
    for (let i: uint32 = 0; i < count; i += 1) {
        result = concat(result, concat(i === 0 ? "<" : ", ", spelling));
    }
    return count === 0 ? "" : concat(result, ">");
}

export function binding(tree: Tree, id: Id<Binding>): string {
    if (tree.receiver(id)) {
        return "self";
    }
    const capture = tree.bindings.at(id).capture;
    if (capture !== null) {
        const receiver = binding(tree, capture.receiver);
        return concat(receiver, concat(".field", decimal(capture.position)));
    }
    const source = tree.localName(id);
    if (source !== null && source.authored) {
        return source.word;
    }
    if (tree.liveFlag(id) && !tree.observedName(id)) {
        return concat("_", tree.bindings.at(id).spelling);
    }
    const wanted = tree.bindings.at(id).wanted;
    if (wanted !== null && wanted === "environment" && !tree.observedName(id)) {
        return "_";
    }
    return tree.bindings.at(id).spelling;
}

export function keyPattern(out: mut<Writer>, tree: Tree, key: Id<Expression> | VariantPath): void {
    if (is<VariantPath>(key)) {
        return pattern(out, key, false);
    }
    const literal = tree.expressionAt(key);
    if (is<TextValue>(literal)) {
        return quote(out, literal.text);
    }
    if (is<Literal>(literal)) {
        return out.text(numberText(literal, false));
    }
    if (is<Global>(literal) && !literal.lazy) {
        return globalName(out, literal);
    }
    throw new Error("Expected a literal pattern");
}

export function pattern(out: mut<Writer>, tag: VariantPath, bind: boolean): void {
    if (tag.path === "") {
        out.text("None");
        return;
    }
    if (tag.optional) {
        out.text("Some(");
    }
    out.path(tag.path);
    out.text(bind ? "(payload)" : "(_)");
    if (tag.optional) {
        out.text(")");
    }
}

export function origin(out: mut<Writer>, tree: Tree, id: Id<Binding>, declaration: boolean, write: boolean): void {
    const local = tree.localName(id);
    if (local === null || !local.authored || tree.receiver(id) || tree.bindings.at(id).capture !== null) {
        return;
    }
    let site = new Authored(out.lineNumber, local.word, declaration, write);
    appendRow(out.authored, move(site));
}

// The author keeps a name that nothing reads, such as the owner of a value that only has to end.
export function unreadName(tree: Tree, id: Id<Binding>): boolean {
    const name = tree.localName(id);
    return name !== null && name.authored && !tree.observedName(id);
}

export function bindingAttributes(out: mut<Writer>, tree: Tree, id: Id<Binding>): void {
    const source = tree.localName(id);
    if (source === null) {
        functionSpelling(out, binding(tree, id));
        return;
    }
    if (tree.receiver(id)) {
        return;
    }
    if (unreadName(tree, id)) {
        out.text("#[allow(unused_variables)]");
        out.line();
    }
    // The author gives a first value that every path replaces before a read.
    if (tree.unreadStart(id)) {
        out.text("#[allow(unused_assignments)]");
        out.line();
    }
    functionSpelling(out, source.word);
}

export function globalName(out: mut<Writer>, row: Global): void {
    if (row.lazy) {
        out.text("(*");
    }
    const name = concat("VALUE_", decimal(row.index));
    out.path(row.local ? name : concat("crate::tsonic_types::", name));
    if (row.lazy) {
        out.text(")");
    }
}

export function typeSpelling(out: mut<Writer>, name: string): void {
    const first = scalarAt(name, 0);
    if (findUnits(name, "_", 0) === null && (first === null || first < 97 || first > 122)) {
        return;
    }
    out.text("#[allow(non_camel_case_types)]");
    out.line();
}

// Rust's own lint names a word that is not in snake case: a capital letter, or two underscores between other characters.
export function mixedCase(name: string): boolean {
    const length = unitLength(name);
    let underscores: uint32 = 0;
    let started = false;
    for (let i: uint32 = 0; i < length; i += 1) {
        const ch = scalarAt(name, i);
        if (ch !== null && ch === 95) {
            underscores += 1;
            continue;
        }
        if ((started && underscores > 1) || (ch !== null && (ch >= 128 || (ch >= 65 && ch <= 90)))) {
            return true;
        }
        started = true;
        underscores = 0;
    }
    return false;
}

export function functionSpelling(out: mut<Writer>, name: string): void {
    if (!mixedCase(name)) {
        return;
    }
    out.text("#[allow(non_snake_case)]");
    out.line();
}

export function routinePath(out: mut<Writer>, item: RoutineName): void {
    out.path(concat("crate::", concat(item.scope(), concat("::", item.name))));
}
