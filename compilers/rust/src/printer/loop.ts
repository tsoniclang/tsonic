import { binding, origin } from "./names.js";
import type { mut } from "@platform/core";
import { decimal } from "../platform/format.js";
import type { Jump, Repeat } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { expression } from "./code.js";
import type { Writer } from "./writer.js";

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
