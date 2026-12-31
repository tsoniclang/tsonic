import type { mut, uint32 } from "@platform/core";
import { decimal } from "../platform/format.js";
import type { Converted, Foreign, NativeResult } from "../tree/expression.js";
import type { Tree } from "../tree/tree.js";
import { printType } from "./types.js";
import { quote } from "./words.js";
import type { Writer } from "./writer.js";

export function nativePath(out: mut<Writer>, tree: Tree, row: Foreign): void {
    out.text(row.target.path);
    const actuals = row.target.actuals;
    if (actuals.count === 0) {
        return;
    }
    out.text("::<");
    for (let i: uint32 = 0; i < actuals.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        printType(out, tree, tree.types.at(tree.types.item(actuals, i)));
    }
    out.text(">");
}

function parameters(out: mut<Writer>, count: uint32, pattern: boolean): void {
    out.text("(");
    for (let i: uint32 = 0; i < count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        out.text("input");
        out.text(decimal(i));
    }
    out.text(pattern && count === 1 ? ",)" : ")");
}

// The match scrutinee has already evaluated the conversions. Its
// temporaries stay live to the end of the selected call.
export function acknowledgedCall(out: mut<Writer>, tree: Tree, row: Foreign): void {
    const premise = row.premise;
    if (premise === null) {
        return;
    }
    const count = row.inputs.count;
    if (count !== 0) {
        out.text(" { ");
        parameters(out, count, true);
        out.text(" => ");
    }
    out.text("// SAFETY: source caller acknowledges ");
    quote(out, premise);
    out.line();
    out.text("unsafe { ");
    nativePath(out, tree, row);
    parameters(out, count, false);
    out.text(count === 0 ? " }" : " } }");
}

export function ioConstructor(out: mut<Writer>): void {
    const path = "tsonic_runtime::Failure::from_io";
    out.text(path);
}

export function nativeError(out: mut<Writer>, row: NativeResult): void {
    if (row.error === "none") {
        return;
    }
    if (row.error !== "failure") {
        if (row.error === "io") {
            out.text(".map_err(|error| ");
            ioConstructor(out);
            out.text("(");
        } else {
            out.text(".map_err(|error| ");
            out.path("tsonic_runtime::fault::from_native");
            out.text("(");
        }
        if (row.error === "display" || row.error === "io") {
            out.text("error");
        } else if (row.error === "debug") {
            out.text('format_args!("{:?}", error)');
        } else {
            out.path("std::any::type_name_of_val");
            out.text("(&error)");
        }
        out.text(", ");
        quote(out, row.site);
        out.text("))");
    }
    out.text("?");
}

// The cursor already owns one box. The callable captures the one native
// iterator and protects its destruction even on exhaustion or failed next.
function cursorStart(out: mut<Writer>): void {
    out.text("{ struct Steps<F>(Option<F>); ");
    out.text("impl<F> Drop for Steps<F> { fn drop(&mut self) { ");
    out.path("tsonic_runtime::native");
    out.text("(|| drop(self.0.take())) } } ");
    out.text(
        "impl<T, F: FnMut(bool) -> Result<Option<T>, tsonic_runtime::Failure>> tsonic_runtime::sequence::Cursor<T> for Steps<F> { ",
    );
    out.text(
        "fn step(&mut self) -> Result<Option<T>, tsonic_runtime::Failure> { let Some(run) = &mut self.0 else { unreachable!() }; run(false) } ",
    );
    out.text(
        "fn close(mut self: Box<Self>) -> Result<(), tsonic_runtime::Failure> { let Some(run) = &mut self.0 else { unreachable!() }; run(true).map(drop) } } ",
    );
    out.text("let mut source = ");
}

export function iteratorStep(out: mut<Writer>, row: Converted, name: string): void {
    out.text(
        "; tsonic_runtime::sequence::cursor(Steps(Some(move |close: bool| tsonic_runtime::native(|| { if close { ",
    );
    const close = row.close;
    if (close !== null) {
        out.text(close);
        out.text("(&mut source)?; ");
    }
    out.text("return Ok(None) } ");
    const fallible = row.container === "iterator-result";
    if (fallible) {
        out.text("let Some(");
    } else {
        out.text("Ok(source.next().map(|");
    }
    out.text(name);
    out.text(fallible ? ") = source.next() else { return Ok(None) }; Ok(Some(" : "| ");
}

export function iteratorStart(out: mut<Writer>, row: Converted): boolean {
    if (row.container !== "iterator" && row.container !== "iterator-result") {
        return false;
    }
    cursorStart(out);
    return true;
}

export function iteratorEnd(out: mut<Writer>): void {
    out.text(")) })))) }");
}
