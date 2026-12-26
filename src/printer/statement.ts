import { is, type mut, type uint32 } from "@platform/core";
import { decimal } from "../platform/format.js";
import type { Block } from "../tree/block.js";
import { Construction, Initialize, Assign, Branch, Declare, Evaluate, Jump, Repeat, Return, type Statement, Store } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import type { Parameter } from "../tree/type.js";
import { printType } from "./types.js";
import { expression } from "./code.js";
import { binding } from "./names.js";
import type { Writer } from "./writer.js";

export function parameter(out: mut<Writer>, tree: Tree, row: Parameter): void {
    out.text("mut ");
    out.text(binding(tree, row.name));
    out.text(": ");
    printType(out, tree, row.type);
}

export function block(out: mut<Writer>, tree: Tree, body: Block): void {
    out.text("{");
    out.depth += 1;
    for (let i: uint32 = 0; i < body.count; i += 1) {
        out.line();
        statement(out, tree, tree.statement(body, i));
    }
    out.depth -= 1;
    out.line();
    out.text("}");
}

function statement(out: mut<Writer>, tree: Tree, row: Statement): void {
    if (is<Construction>(row)) {
        construction(out, tree, row);
    } else if (is<Initialize>(row)) {
        out.text("(&raw mut ");
        expression(out, tree, row.place);
        out.text(").write(");
        expression(out, tree, row.value);
        out.text(")");
    } else if (is<Declare>(row)) {
        out.text("let ");
        parameter(out, tree, row.variable);
    } else if (is<Store>(row)) {
        expression(out, tree, row.place);
        out.text(" = ");
        expression(out, tree, row.value);
    } else if (is<Assign>(row)) {
        out.text(binding(tree, row.target));
        out.text(" = ");
        expression(out, tree, row.value);
    } else if (is<Evaluate>(row)) expression(out, tree, row.value);
    else if (is<Return>(row)) {
        out.text("return");
        if (row.failure) out.text(" Err(");
        else if (row.success) out.text(" Ok(");
        const value = row.value;
        if (value !== null) {
            if (!row.success && !row.failure) out.text(" ");
            expression(out, tree, value);
        } else if (row.success) out.text("()");
        if (row.success || row.failure) out.text(")");
    } else if (is<Branch>(row)) {
        out.text("if ");
        expression(out, tree, row.test);
        out.text(" ");
        block(out, tree, row.yes);
        out.text(" else ");
        block(out, tree, row.no);
        return;
    } else if (is<Repeat>(row)) {
        out.text("'outer");
        out.text(decimal(row.label));
        out.text(": loop {");
        out.depth += 1;
        out.line();
        out.text("'step");
        out.text(decimal(row.label));
        out.text(": ");
        block(out, tree, row.body);
        out.line();
        block(out, tree, row.step);
        out.depth -= 1;
        out.line();
        out.text("}");
        return;
    } else if (is<Jump>(row)) {
        out.text(row.next ? "break 'step" : "break 'outer");
        out.text(decimal(row.label));
    }
    out.text(";");
}

function construction(out: mut<Writer>, tree: Tree, row: Construction): void {
    const name = binding(tree, row.name);
    out.text("let mut space");
    out.text(name);
    out.text(" = tsonic_runtime::Space::<");
    out.text(row.type);
    out.text(">::new();");
    out.line();
    out.text("let ");
    out.text(name);
    out.text(" = space");
    out.text(name);
    out.text(".at()");
    if (row.empty) {
        out.text(";");
        out.line();
        out.text("(*");
        out.text(name);
        out.text(").empty = 0");
    }
}
