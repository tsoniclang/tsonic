import { Error, is, type mut, type uint32 } from "@platform/core";
import { decimal } from "../platform/format.js";
import type { Block } from "../tree/block.js";
import { Storage, Destroy, Guarded, Handled, Construction, Initialize, Assign, Branch, Declare, Evaluate, Jump, Repeat, Return, type Statement, Store } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import type { Parameter } from "../tree/type.js";
import { printType } from "./types.js";
import { expression, printExpression } from "./code.js";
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
    if (is<Handled>(row)) return handled(out, tree, row);
    if (is<Guarded>(row)) return guarded(out, tree, row);
    if (is<Storage>(row)) storage(out, tree, row);
    else if (is<Destroy>(row)) {
        destroy(out, tree, row);
    } else if (is<Construction>(row)) {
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
        const manual = tree.bindings.at(row.target).manual;
        out.text(manual ? ".write(" : " = ");
        expression(out, tree, row.value);
        if (manual) out.text(")");
    } else if (is<Evaluate>(row)) expression(out, tree, row.value);
    else if (is<Return>(row)) {
        returned(out, tree, row);
    } else if (is<Branch>(row)) {
        out.text("if ");
        expression(out, tree, row.test);
        out.text(" ");
        block(out, tree, row.yes);
        out.text(" else ");
        block(out, tree, row.no);
        return;
    } else if (is<Repeat>(row)) {
        repeat(out, tree, row);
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

function destroy(out: mut<Writer>, tree: Tree, row: Destroy): void {
    if (row.native) {
        out.text("core::mem::drop(");
        expression(out, tree, row.value);
        out.text(")");
        return;
    }
    for (let i: uint32 = 0; i < row.depth; i += 1) {
        out.text("for item in ");
        if (i === 0) expression(out, tree, row.value);
        else out.text("item");
        out.text(".into_iter().rev() { ");
    }
    if (row.depth === 0) expression(out, tree, row.value);
    else out.text("item");
    out.text(".release()");
    for (let i: uint32 = 0; i < row.depth; i += 1) out.text(" }");
}

function sequence(out: mut<Writer>, tree: Tree, rows: Block): void {
    for (let i: uint32 = 0; i < rows.count; i += 1) {
        statement(out, tree, tree.statement(rows, i));
        out.line();
    }
}

function guarded(out: mut<Writer>, tree: Tree, row: Guarded): void {
    sequence(out, tree, row.before);
    const id = row.action;
    if (id !== null) {
        const action = tree.statementAt(id);
        if (row.failed.count === 0 && (!row.fallible || out.handler === "")) statement(out, tree, action);
        else if (is<Assign>(action) || is<Evaluate>(action)) {
            if (is<Assign>(action)) {
                out.text(binding(tree, action.target));
                out.text(tree.bindings.at(action.target).manual ? ".write(" : " = ");
            }
            out.text("match ");
            printExpression(out, tree, action.value, false);
            out.text(" { Ok(value) => value, Err(error) => {");
            out.depth += 1;
            out.line();
            sequence(out, tree, row.failed);
            if (out.handler === "") out.text("return Err(error);");
            else {
                out.text("break 'catch");
                out.text(out.handler);
                out.text(" error;");
            }
            out.depth -= 1;
            out.line();
            out.text(is<Assign>(action) && tree.bindings.at(action.target).manual ? "} });" : "} };");
        } else throw new Error("A failure edge requires a fallible action");
    }
    const after = row.after;
    if (after !== null && after.count !== 0) {
        out.line();
        sequence(out, tree, after);
    }
}

function storage(out: mut<Writer>, tree: Tree, row: Storage): void {
    const name = binding(tree, row.variable.name);
    out.text("let mut space");
    out.text(name);
    out.text(" = tsonic_runtime::Space::<");
    printType(out, tree, row.variable.type);
    out.text(">::new();");
    out.line();
    if (row.input) {
        out.text("space");
        out.text(name);
        out.text(".fill(");
        out.text(name);
        out.text(");");
        out.line();
    }
    out.text("let ");
    out.text(name);
    out.text(" = space");
    out.text(name);
    out.text(".at()");
}

function repeat(out: mut<Writer>, tree: Tree, row: Repeat): void {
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
}

// A labeled block returns the error by value. Only the protected body
// targets this handler. Its catch block inherits the enclosing target.
function handled(out: mut<Writer>, tree: Tree, row: Handled): void {
    const outer = out.handler;
    const label = decimal(row.error.position);
    out.text("'done");
    out.text(label);
    out.text(": {");
    out.depth += 1;
    out.line();
    out.text(binding(tree, row.error));
    out.text(" = 'catch");
    out.text(label);
    out.text(": {");
    out.depth += 1;
    out.line();
    out.handler = label;
    sequence(out, tree, row.body);
    out.handler = outer;
    out.text("break 'done");
    out.text(label);
    out.text(";");
    out.depth -= 1;
    out.line();
    out.text("};");
    out.line();
    sequence(out, tree, row.handler);
    out.depth -= 1;
    out.line();
    out.text("}");
}

function returned(out: mut<Writer>, tree: Tree, row: Return): void {
    if (row.failure && out.handler !== "") {
        const thrown = row.value;
        if (thrown === null) throw new Error("Missing thrown error");
        out.text("break 'catch");
        out.text(out.handler);
        out.text(" ");
        expression(out, tree, thrown);
        return;
    }
    out.text("return");
    if (row.failure) out.text(" Err(");
    else if (row.success) out.text(" Ok(");
    const value = row.value;
    if (value !== null) {
        if (!row.success && !row.failure) out.text(" ");
        expression(out, tree, value);
    } else if (row.success) out.text("()");
    if (row.success || row.failure) out.text(")");
}
