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
    if (scan !== null) {
        out.text("let mut ts0_iter");
        out.text(decimal(scan.request));
        out.text(" = ");
        expression(out, tree, scan.iterator);
        out.text(";");
        out.line();
    }
    if (row.head.outer) {
        out.text("'outer");
        out.text(decimal(row.label));
        out.text(": ");
    }
    out.text(row.head.test === null ? "loop " : "while ");
}

export function stepLabel(out: mut<Writer>, row: Repeat): void {
    out.text("'step");
    out.text(decimal(row.label));
    out.text(": ");
}

export function openConsumer(out: mut<Writer>, row: Repeat): void {
    out.text("'outer");
    out.text(decimal(row.label));
    out.text(": { ");
}

export function closeConsumer(out: mut<Writer>, unit: boolean): void {
    out.text(" }");
    out.line();
    out.text(
        unit
            ? "core::ops::ControlFlow::Break(())"
            : "core::ops::ControlFlow::Break((0u32, None::<tsonic_runtime::Failure>))",
    );
}
