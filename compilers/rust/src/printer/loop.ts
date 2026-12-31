import { binding, origin } from "./names.js";
import { is, type mut } from "@platform/core";
import { decimal } from "../platform/format.js";
import { type Hold, type Jump, type Repeat, Store } from "../tree/statement.js";
import { Literal } from "../tree/literal.js";
import { Binary, Variable } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import { expression } from "./code.js";
import type { Writer } from "./writer.js";

export function rangeHead(out: mut<Writer>, tree: Tree, initial: Hold, row: Repeat): boolean {
    const counter = row.head.counter;
    const condition = row.head.test;
    if (
        counter === null ||
        !counter.same(initial.target) ||
        condition === null ||
        row.head.step ||
        row.head.prepare.count !== 0 ||
        row.step.count !== 1 ||
        initial.variant !== null ||
        !initial.authored
    ) {
        return false;
    }
    const test = tree.expressionAt(condition);
    const step = tree.statement(row.step, 0);
    if (!is<Binary>(test) || test.operator.text !== "<" || !is<Store>(step)) {
        return false;
    }
    const left = tree.expressionAt(test.left);
    const end = tree.expressionAt(test.right);
    if (!is<Variable>(left) || !left.name.same(counter) || left.take || left.write) {
        return false;
    }
    if (is<Variable>(end)) {
        const bound = tree.bindings.at(end.name);
        if (
            end.take ||
            end.write ||
            bound.capture !== null ||
            bound.manual ||
            bound.local === null ||
            tree.mutable(end.name) ||
            tree.reference(end.name)
        ) {
            return false;
        }
    } else if (!is<Literal>(end)) {
        return false;
    }
    const target = tree.expressionAt(step.place);
    const addition = tree.expressionAt(step.value);
    if (
        !is<Variable>(target) ||
        !target.name.same(counter) ||
        !is<Binary>(addition) ||
        addition.operator.text !== "+" ||
        !addition.left.same(step.place)
    ) {
        return false;
    }
    const one = tree.expressionAt(addition.right);
    if (
        !is<Literal>(one) ||
        (one.type.name !== "i32" && one.type.name !== "u32" && one.type.name !== "i64" && one.type.name !== "u64") ||
        one.bits.word0 !== 0 ||
        one.bits.word1 !== 0 ||
        one.bits.word2 !== 0 ||
        one.bits.word3 !== 1
    ) {
        return false;
    }
    if (row.head.outer) {
        out.text("'outer");
        out.text(decimal(row.label));
        out.text(": ");
    }
    out.text("for ");
    origin(out, tree, counter, true, true);
    out.text(binding(tree, counter));
    out.text(" in ");
    expression(out, tree, initial.value);
    out.text("..");
    expression(out, tree, test.right);
    out.text(" ");
    return true;
}

export function jump(out: mut<Writer>, row: Jump): void {
    out.text(row.target);
    if (row.target !== "break" && row.target !== "continue") {
        out.text(decimal(row.label));
    }
}

export function opening(out: mut<Writer>, tree: Tree, row: Repeat): void {
    const scan = row.traversal;
    const key = decimal(row.label);
    if (scan !== null && scan.changing) {
        out.text("let mut ts0_index");
        out.text(key);
        out.text(" = 0usize;");
        out.line();
    }
    if (row.head.outer) {
        out.text("'outer");
        out.text(key);
        out.text(": ");
    }
    if (scan !== null) {
        const index = scan.index;
        const item =
            tree.bindings.at(scan.item).local === null || tree.observedName(scan.item) ? binding(tree, scan.item) : "_";
        if (scan.changing) {
            out.text("while ts0_index");
            out.text(key);
            out.text(" < (");
            expression(out, tree, scan.iterator);
            out.text(").len() {");
            out.depth += 1;
            out.line();
            if (index !== null) {
                out.text("let ");
                out.text(binding(tree, index));
                out.text(" = ts0_index");
                out.text(key);
                out.text(" as u32;");
                out.line();
            }
            out.text("let ");
            if (item !== "_") {
                origin(out, tree, scan.item, true, false);
            }
            out.text(item);
            out.text(scan.copy ? " = (" : " = &(");
            expression(out, tree, scan.iterator);
            out.text(")[ts0_index");
            out.text(key);
            out.text("];");
            out.line();
            out.text("ts0_index");
            out.text(key);
            out.text(" += 1;");
            out.line();
        } else {
            out.text("for ");
            if (index !== null) {
                out.text("(ts0_at, ");
            }
            if (item !== "_") {
                origin(out, tree, scan.item, true, false);
                if (scan.copy) {
                    out.text("&");
                }
            }
            out.text(item);
            if (index !== null) {
                out.text(")");
            }
            out.text(" in ");
            expression(out, tree, scan.iterator);
            out.text(" ");
            if (index !== null) {
                out.text("{");
                out.depth += 1;
                out.line();
                out.text("let ");
                out.text(binding(tree, index));
                out.text(" = ts0_at as u32;");
                out.line();
            }
        }
        return;
    }
    out.text(row.head.test === null ? "loop " : "while ");
}

export function stepLabel(out: mut<Writer>, row: Repeat): void {
    out.text("'step");
    out.text(decimal(row.label));
    out.text(": ");
}
