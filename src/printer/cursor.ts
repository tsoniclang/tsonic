import { decimal } from "../platform/format.js";
import { is, type mut, type uint32 } from "@platform/core";
import type { Cursor } from "../tree/routine.js";
import { Declare } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import type { Parameter } from "../tree/type.js";
import type { Run } from "../tree/run.js";
import { binding } from "./names.js";
import { block, parameter, statement } from "./statement.js";
import { printType } from "./types.js";
import type { Writer } from "./writer.js";

function fields(out: mut<Writer>, tree: Tree, rows: Run<Parameter>, mode: string): void {
    for (let i: uint32 = 0; i < rows.count; i += 1) {
        const row = tree.parameters.at(tree.parameters.item(rows, i));
        const name = binding(tree, row.name);
        if (mode === "inputs") {
            if (i !== 0) out.text(", ");
            parameter(out, tree, row);
        } else if (mode === "args") {
            if (i !== 0) out.text(", ");
            out.text(name);
        } else if (mode === "field") {
            out.text(name);
            out.text(": ");
            printType(out, tree, row.type);
            out.text(", ");
        } else if (mode === "default") {
            out.text(name);
            out.text(": Default::default(), ");
        } else if (mode === "save") {
            out.text("self.");
            out.text(name);
            out.text(" = ");
            out.text(name);
            out.text("; ");
        } else {
            if (mode === "input") out.text("let mut ");
            out.text(name);
            out.text(" = self.");
            out.text(name);
            out.text("; ");
        }
    }
}

function construct(out: mut<Writer>, tree: Tree, row: Cursor): void {
    const name = row.routine.name;
    const args = row.routine.inputs;
    out.text(row.routine.effects.contract ? "#[inline] pub(crate) unsafe fn " : "#[inline] pub(crate) fn ");
    out.text(name);
    out.text("_cursor(");
    fields(out, tree, args, "inputs");
    out.text(") -> Cursor_");
    out.text(name);
    out.text(" { Cursor_");
    out.text(name);
    out.text(" { started: false, ");
    fields(out, tree, row.locals, "default");
    fields(out, tree, args, "args");
    out.text(" } }");
    out.line();
    out.text(row.routine.effects.contract ? "pub unsafe fn " : "pub fn ");
    out.text(name);
    out.text("(");
    fields(out, tree, args, "inputs");
    out.text(") -> ");
    printType(out, tree, row.routine.result);
    out.text(" { let mut state = ");
    if (row.routine.effects.contract) out.text("unsafe { ");
    out.text(name);
    out.text("_cursor(");
    fields(out, tree, args, "args");
    out.text(row.routine.effects.contract ? ") }" : ")");
    out.text("; tsonic_runtime::sequence::cursor(move || Ok(state.next())) }");
    out.line();
}

function advance(out: mut<Writer>, tree: Tree, row: Cursor): void {
    const routine = row.routine;
    out.text("#[inline] pub(crate) fn next(&mut self) -> Option<");
    printType(out, tree, row.element);
    out.text("> { loop { if let Some(value) = self.step()? { return Some(value); } } }");
    out.line();
    out.text("#[inline] fn step(&mut self) -> Option<Option<");
    printType(out, tree, row.element);
    out.text(">> {");
    out.depth += 1;
    out.line();
    const body = routine.body;
    let i: uint32 = 0;
    while (i < body.count && is<Declare>(tree.statement(body, i))) {
        statement(out, tree, tree.statement(body, i));
        out.line();
        i += 1;
    }
    fields(out, tree, routine.inputs, "input");
    fields(out, tree, row.locals, "restore");
    out.line();
    out.cursor = true;
    out.text("if !self.started {");
    while (i < row.index) {
        statement(out, tree, tree.statement(body, i));
        i += 1;
    }
    out.text("} else ");
    block(out, tree, row.loop.step);
    out.line();
    out.text("let item = 'produced: { 'outer");
    out.text(decimal(row.loop.label));
    out.text(": { 'step");
    out.text(decimal(row.loop.label));
    out.text(": ");
    block(out, tree, row.loop.body);
    out.text(" break 'produced Some(None); } None };");
    out.cursor = false;
    out.line();
    fields(out, tree, routine.inputs, "save");
    fields(out, tree, row.locals, "save");
    out.line();
    out.text("self.started = true;");
    out.line();
    out.text("item");
    out.depth -= 1;
    out.line();
    out.text("}");
}

export function cursor(out: mut<Writer>, tree: Tree, row: Cursor): void {
    const name = row.routine.name;
    out.text("pub(crate) struct Cursor_");
    out.text(name);
    out.text(" { started: bool, ");
    fields(out, tree, row.routine.inputs, "field");
    fields(out, tree, row.locals, "field");
    out.text("}");
    out.line();
    construct(out, tree, row);
    out.text("impl Cursor_");
    out.text(name);
    out.text(" {");
    out.line();
    advance(out, tree, row);
    out.text(" }");
    out.line();
    out.text("impl tsonic_runtime::TryRelease for Cursor_");
    out.text(name);
    out.text(" { fn try_release(self) -> Result<(), tsonic_runtime::Failure> { Ok(()) } }");
    out.line();
    out.text("impl tsonic_runtime::Release for Cursor_");
    out.text(name);
    out.text(" { fn release(self) {} }");
}
