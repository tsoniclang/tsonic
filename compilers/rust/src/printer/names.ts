import { findUnits, scalarAt, unitLength } from "@platform/strings";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { numberText } from "./numbers.js";
import { quote } from "./words.js";
import { Literal } from "../tree/literal.js";
import { type Expression, type Global, VariantPath, TextValue } from "../tree/expression.js";
import type { Writer } from "./writer.js";
import type { Id } from "@base/identity/id";
import { concat, decimal } from "../platform/format.js";
import type { RoutineName } from "../tree/routine.js";
import type { Binding } from "../tree/binding.js";
import type { Tree } from "../tree/tree.js";

export function binding(tree: Tree, id: Id<Binding>): string {
    if (tree.receiver(id)) {
        return "self";
    }
    const capture = tree.bindings.at(id).capture;
    if (capture !== null) {
        const receiver = binding(tree, capture.receiver);
        const field = concat(concat("(*", receiver), concat(").field", decimal(capture.position)));
        if (tree.bindings.at(id).manual) {
            return concat("(&raw mut ", concat(field, ")"));
        }
        return field;
    }
    const source = tree.localName(id);
    if (source !== null) {
        return source.word;
    }
    const wanted = tree.bindings.at(id).wanted;
    return concat(wanted === null ? "_v" : wanted, decimal(id.position));
}

export function keyPattern(out: mut<Writer>, tree: Tree, key: Id<Expression> | VariantPath): void {
    if (is<VariantPath>(key)) {
        return pattern(out, key, false);
    }
    const literal = tree.expressions.at(key);
    if (is<TextValue>(literal)) {
        return quote(out, literal.text);
    }
    if (is<Literal>(literal)) {
        return out.text(numberText(literal, false));
    }
    throw new Error("Expected a literal pattern");
}

export function patternValue(out: mut<Writer>, index: uint32): void {
    out.text("crate::PATTERN_");
    out.text(decimal(index));
    out.text(".clone()");
}

export function pattern(out: mut<Writer>, tag: VariantPath, bind: boolean): void {
    if (tag.path === "") {
        out.text("None");
        return;
    }
    if (tag.optional) {
        out.text("Some(");
    }
    out.text(tag.path);
    out.text(bind ? "(payload)" : "(_)");
    if (tag.optional) {
        out.text(")");
    }
}

export function bindingAttributes(out: mut<Writer>, tree: Tree, id: Id<Binding>): void {
    const source = tree.localName(id);
    if (source === null || tree.receiver(id)) {
        return;
    }
    if (!tree.observedName(id)) {
        out.text("#[allow(unused_variables)] ");
    }
    functionSpelling(out, source.word);
}

export function globalName(out: mut<Writer>, row: Global): void {
    if (row.lazy || row.fixed) {
        out.text("(*");
    }
    out.text(row.local ? "self::VALUE_" : "crate::tsonic_types::VALUE_");
    out.text(decimal(row.index));
    if (row.lazy || row.fixed) {
        out.text(row.fixed ? ".get())" : ")");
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

export function mixedCase(name: string): boolean {
    for (let i: uint32 = 0; i < unitLength(name); i += 1) {
        const ch = scalarAt(name, i);
        if (ch !== null && (ch >= 128 || (ch >= 65 && ch <= 90))) {
            return true;
        }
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
    out.text("crate::");
    out.text(item.scope());
    out.text("::");
    out.text(item.name);
}
