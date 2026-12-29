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
    const path = out.report ? "crate::ts0_io" : "tsonic_runtime::Failure::from_io";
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
            out.text(".map_err(|error| tsonic_runtime::fault::from_native(");
        }
        if (row.error === "display" || row.error === "io") {
            out.text("error");
        } else if (row.error === "debug") {
            out.text('format_args!("{:?}", error)');
        } else {
            out.text("std::any::type_name_of_val(&error)");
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
    out.text("impl<F> Drop for Steps<F> { fn drop(&mut self) { tsonic_runtime::native(|| drop(self.0.take())) } } ");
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

function cursorStep(out: mut<Writer>, row: Converted, name: string): void {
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

// The only indirect boundary is a stored cursor. In a single traversal
// Rust monomorphizes the iterator, conversion and consumer together.
function walkStart(out: mut<Writer>, fallible: boolean): void {
    const converted = fallible ? "Result<T, tsonic_runtime::Failure>" : "T";
    out.text("{ use tsonic_runtime::sequence::{Direct, Walk, Round}; use tsonic_runtime::task::Delivery::{self, *}; ");
    out.text("struct Steps<I, F, C>(I, F, C); ");
    out.text("impl<I: Iterator, T, F: FnMut(I::Item) -> ");
    out.text(converted);
    out.text(", C: FnOnce(&mut I) -> Result<(), tsonic_runtime::Failure>> Walk for Steps<I, F, C> { ");
    out.text("type Item = T; fn run(self, opened: bool, each: &mut (impl Round<T> + ?Sized)) -> Delivery<()> { ");
    out.text("let Self(mut source, mut convert, close) = self; ");
    out.text("let end = 'run: { if !opened { break 'run None } ");
    out.text("for value in std::iter::from_fn(|| tsonic_runtime::native(|| source.next().map(&mut convert))) { ");
    if (fallible) {
        out.text("let value = match value { Ok(item) => item, Err(error) => break 'run Some(Failed(error)) }; ");
    }
    out.text("if each(value).is_break() { break 'run None } } Some(Delivered(())) }; ");
    out.text("let end = end.unwrap_or_else(|| Closed(tsonic_runtime::native(|| close(&mut source)))); ");
    out.text("tsonic_runtime::native(|| drop(source)); end } } ");
    out.text("fn walk<I: Iterator, T>(source: I, convert: impl FnMut(I::Item) -> ");
    out.text(converted);
    out.text(", close: impl FnOnce(&mut I) -> Result<(), tsonic_runtime::Failure>) -> Direct<impl Walk<Item = T>> { ");
    out.text("Direct::Live(Steps(source, convert, close)) } walk(");
}

function concrete(row: Converted): boolean {
    return row.container === "walk" || row.container === "walk-result";
}

export function iteratorStart(out: mut<Writer>, row: Converted): boolean {
    if (concrete(row)) {
        walkStart(out, row.container === "walk-result");
    } else if (row.container === "iterator" || row.container === "iterator-result") {
        cursorStart(out);
    } else {
        return false;
    }
    return true;
}

export function iteratorStep(out: mut<Writer>, row: Converted, name: string): void {
    if (!concrete(row)) {
        return cursorStep(out, row, name);
    }
    out.text(", |");
    out.text(name);
    out.text(row.container === "walk-result" ? "| Ok(" : "| ");
}

export function iteratorEnd(out: mut<Writer>, row: Converted): void {
    if (!concrete(row)) {
        return out.text(")) })))) }");
    }
    if (row.container === "walk-result") {
        out.text(")");
    }
    out.text(", ");
    out.text(row.close ?? "|_| Ok(())");
    out.text(") }");
}
