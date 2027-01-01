import { binding, origin } from "./names.js";
import { is, type mut } from "@platform/core";
import { concat, decimal } from "../platform/format.js";
import { type Hold, type Jump, type Repeat, Store } from "../tree/statement.js";
import { inferredInteger } from "./numbers.js";
import { Literal } from "../tree/literal.js";
import { Binary, Variable } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import { expression } from "./code.js";
import type { Writer } from "./writer.js";

function outer(out: mut<Writer>, tree: Tree, row: Repeat): void {
    const name = row.head.name;
    if (name !== null) {
        out.text("'");
        out.text(name);
        out.text(": ");
    } else if (row.head.outer) {
        out.text("'");
        out.text(tree.destination(concat("outer", decimal(row.label))));
        out.text(": ");
    }
}

export function rangeLoop(out: mut<Writer>, tree: Tree, initial: Hold, row: Repeat): boolean {
    const counter = row.head.counter;
    const condition = row.head.test;
    if (
        counter === null ||
        !counter.same(initial.target) ||
        condition === null ||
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
    if (!row.head.counterUsed) {
        out.text("#[allow(unused_variables)]");
        out.line();
    }
    outer(out, tree, row);
    out.text("for ");
    origin(out, tree, counter, true, true);
    out.text(binding(tree, counter));
    out.text(" in ");
    const start = tree.expressionAt(initial.value);
    const digits = is<Literal>(start) && is<Variable>(tree.expressionAt(test.right)) ? inferredInteger(start) : null;
    if (digits === null) {
        expression(out, tree, initial.value);
    } else {
        out.text(digits);
    }
    out.text("..");
    expression(out, tree, test.right);
    out.text(" ");
    const outerRange = out.range;
    out.range = row.label;
    const blocks = out.blocks;
    blocks.block(out, tree, row.body);
    out.range = outerRange;
    return true;
}

export function jump(out: mut<Writer>, tree: Tree, row: Jump): void {
    if (row.target === "break 'step" && out.range !== null && out.range === row.label) {
        return out.text("continue");
    }
    const name = row.name;
    if (name !== null) {
        out.text(row.target === "break" ? "break '" : "continue '");
        return out.text(name);
    }
    if (row.target === "break" || row.target === "continue") {
        return out.text(row.target);
    }
    out.text(row.target === "continue 'outer" ? "continue '" : "break '");
    const stem = row.target === "break 'step" ? "step" : "outer";
    out.text(tree.destination(concat(stem, decimal(row.label))));
}

export function opening(out: mut<Writer>, tree: Tree, row: Repeat): void {
    const scan = row.traversal;
    const cursor = scan === null ? null : scan.cursor;
    const key = cursor === null ? null : binding(tree, cursor);
    if (key !== null) {
        out.text("let mut ");
        out.text(key);
        out.text(" = 0usize;");
        out.line();
    }
    outer(out, tree, row);
    if (scan !== null) {
        const index = scan.index;
        const item =
            tree.bindings.at(scan.item).local === null || tree.observedName(scan.item) ? binding(tree, scan.item) : "_";
        if (key !== null) {
            const plain = is<Variable>(tree.expressionAt(scan.iterator));
            out.text("while ");
            out.text(key);
            out.text(plain ? " < " : " < (");
            expression(out, tree, scan.iterator);
            out.text(plain ? ".len() {" : ").len() {");
            out.depth += 1;
            out.line();
            if (index !== null) {
                out.text("let ");
                out.text(binding(tree, index));
                out.text(" = ");
                out.text(key);
                out.text(" as u32;");
                out.line();
            }
            out.text("let ");
            if (item !== "_") {
                origin(out, tree, scan.item, true, false);
            }
            out.text(item);
            out.text(scan.copy ? " = " : " = &");
            if (!plain) {
                out.text("(");
            }
            expression(out, tree, scan.iterator);
            out.text(plain ? "[" : ")[");
            out.text(key);
            out.text("];");
            out.line();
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
    const test = row.head.test;
    if (test !== null) {
        if (row.head.prepare.count !== 0) {
            out.text("{");
            out.depth += 1;
            out.line();
            const blocks = out.blocks;
            blocks.sequence(out, tree, row.head.prepare);
        }
        expression(out, tree, test);
        if (row.head.prepare.count !== 0) {
            out.depth -= 1;
            out.line();
            out.text("}");
        }
        out.text(" ");
    }
}

export function stepLabel(out: mut<Writer>, tree: Tree, row: Repeat): void {
    out.text("'");
    out.text(tree.destination(concat("step", decimal(row.label))));
    out.text(": ");
}
