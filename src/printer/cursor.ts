import { is, type mut, type uint32 } from "@platform/core";
import type { Cursor } from "../tree/routine.js";
import { Declare, Repeat } from "../tree/statement.js";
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
    out.text("#[inline] pub(crate) fn ");
    out.text(name);
    out.text("_cursor(");
    fields(out, tree, args, "inputs");
    out.text(") -> Cursor_");
    out.text(name);
    out.text(" { Cursor_");
    out.text(name);
    out.text(" { phase: Phase_");
    out.text(name);
    out.text("::New, ");
    fields(out, tree, row.locals, "default");
    fields(out, tree, args, "args");
    out.text(" } }");
    out.line();
    out.text("pub fn ");
    out.text(name);
    out.text("(");
    fields(out, tree, args, "inputs");
    out.text(") -> ");
    printType(out, tree, row.routine.result);
    out.text(" { let mut state = ");
    out.text(name);
    out.text("_cursor(");
    fields(out, tree, args, "args");
    out.text("); tsonic_runtime::sequence::cursor(move || state.next()) }");
    out.line();
}

function advance(out: mut<Writer>, tree: Tree, row: Cursor): void {
    const routine = row.routine;
    out.text("#[inline] pub(crate) fn next(&mut self) -> Result<Option<");
    printType(out, tree, row.element);
    out.text(">, tsonic_runtime::Failure> { unsafe {");
    out.depth += 1;
    out.line();
    out.text("use self::Phase_");
    out.text(routine.name);
    out.text(" as Phase;");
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
    out.text("match self.phase { Phase::Done => return Ok(None), Phase::New => {");
    while (i < body.count && !is<Repeat>(tree.statement(body, i))) {
        statement(out, tree, tree.statement(body, i));
        i += 1;
    }
    out.text("}, Phase::Resume => ");
    const loop = tree.statement(body, i);
    if (is<Repeat>(loop)) block(out, tree, loop.step);
    out.text(" }");
    out.line();
    out.text("let item = 'produced: {");
    statement(out, tree, loop);
    out.text(" None };");
    out.cursor = false;
    out.line();
    fields(out, tree, routine.inputs, "save");
    fields(out, tree, row.locals, "save");
    out.line();
    out.text("self.phase = if item.is_some() { Phase::Resume } else { Phase::Done };");
    out.line();
    out.text("Ok(item)");
    out.depth -= 1;
    out.line();
    out.text("} }");
}

export function cursor(out: mut<Writer>, tree: Tree, row: Cursor): void {
    const name = row.routine.name;
    out.text("enum Phase_");
    out.text(name);
    out.text(" { New, Resume, Done }");
    out.line();
    out.text("pub(crate) struct Cursor_");
    out.text(name);
    out.text(" { phase: Phase_");
    out.text(name);
    out.text(", ");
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
