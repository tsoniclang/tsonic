import { printDriver } from "./frame.js";
import { walker } from "./walk.js";
import { binding, functionSpelling, typeSpelling } from "./names.js";
import { Error } from "@platform/core";
import { TextIndex } from "@base/text/text-index";
import { appendRow, createList, rowAt, rowCount } from "@platform/list";
import { scalarAt, findUnits, sliceUnits, startsAt, unitLength } from "@platform/strings";
import { concat, decimal } from "../platform/format.js";
import type { Fault } from "../tree/report.js";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
import { enumeration } from "./enum.js";
import { attributes, exportName } from "./attributes.js";
import { quote } from "./words.js";
import { expression } from "./code.js";
import {
    type Item,
    type Boundary,
    SliceView,
    NativeAlias,
    LoanEnum,
    StaticValue,
    Notice,
    Pattern,
    Trait,
    Arrow,
    Enumeration,
    Export,
    Module,
    Start,
    Struct,
} from "../tree/item.js";
import { Routine, walkOnly, bothEntries, localRequests, localBoth } from "../tree/routine.js";
import type { Tree } from "../tree/tree.js";
import { sliceView, structure, trait } from "./struct.js";
import { arrowType, parameter, printType, taskResult } from "./types.js";
import { block } from "./statement.js";
import { Writer } from "./writer.js";
import { ioFactory } from "./report.js";

function localProducer(row: Routine): boolean {
    return row.effects.yields && (row.effects.entries === localRequests || row.effects.entries === localBoth);
}

function routine(out: mut<Writer>, tree: Tree, row: Routine): void {
    if (row.effects.yields && !row.effects.waits && row.effects.entries === walkOnly) {
        return walker(out, tree, row);
    }
    if (localProducer(row)) {
        return producer(out, tree, row);
    }
    const owner = row.item.owner;
    if (owner !== null) {
        out.text("impl crate::");
        out.text(owner);
        out.text(" {");
        out.depth += 1;
        out.line();
    }
    functionSpelling(out, row.item.name);
    if (row.effects.callsSelf) {
        out.text("#[allow(unconditional_recursion)]");
        out.line();
    }
    const symbol = attributes(out, tree, row.effects.attributes, null);
    if (row.effects.inline) {
        out.text("#[inline]");
        out.line();
    }
    out.text(owner === null ? "pub " : "pub(crate) ");
    if (row.effects.waits && !row.effects.yields) {
        out.text("async ");
    }
    out.text(row.effects.contract ? "unsafe fn " : "fn ");
    out.text(row.item.name);
    if (row.scoped) {
        out.text("<'scope>");
    }
    out.text("(");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        const input = tree.parameters.at(tree.parameters.item(row.inputs, i));
        if (tree.receiver(input.name)) {
            out.text(
                input.type.name === "&"
                    ? "&self"
                    : input.type.name === "&mut"
                      ? "&mut self"
                      : tree.mutable(input.name)
                        ? "mut self"
                        : "self",
            );
        } else {
            parameter(out, tree, input);
        }
    }
    out.text(") -> ");
    const task = row.effects.waits && !row.effects.yields;
    if (task) {
        out.text("tsonic_runtime::task::Delivery<");
    } else if (row.effects.fails) {
        out.text("Result<");
    }
    printType(out, tree, row.result);
    if (task) {
        out.text(">");
    } else if (row.effects.fails) {
        out.text(", tsonic_runtime::Failure>");
    }
    if (row.effects.yields) {
        producer(out, tree, row);
    } else {
        out.text(" ");
        block(out, tree, row.body);
        endImplementation(out, row);
    }
    if (symbol !== null) {
        fixedExport(out, tree, row, symbol);
    }
}

function endImplementation(out: mut<Writer>, row: Routine): void {
    if (row.item.owner === null) {
        return;
    }
    out.depth -= 1;
    out.line();
    out.text("}");
}

function fixedExport(out: mut<Writer>, tree: Tree, row: Routine, symbol: string): void {
    out.line();
    out.text("mod ts0_export_");
    out.text(row.item.worker);
    out.text(" {");
    out.depth += 1;
    out.line();
    exportName(out, symbol);
    out.text('pub extern "C" fn entry(');
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        out.text("a");
        out.text(decimal(i));
        out.text(": ");
        printType(out, tree, tree.parameters.at(tree.parameters.item(row.inputs, i)).type);
    }
    out.text(") -> ");
    printType(out, tree, row.result);
    const owner = row.item.owner;
    if (owner === null) {
        out.text(" { super::");
    } else {
        out.text(" { crate::");
        out.text(owner);
        out.text("::");
    }
    out.text(row.item.name);
    if (row.scoped) {
        out.text("<'scope>");
    }
    out.text("(");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        out.text("a");
        out.text(decimal(i));
    }
    out.text(") }");
    out.depth -= 1;
    out.line();
    out.text("}");
}

// Both storage forms enter the very same future. Only the adapter
// returning an independent sequence needs a type-erased allocation.
function producer(out: mut<Writer>, tree: Tree, row: Routine): void {
    const mixed = !row.effects.waits && (row.effects.entries === bothEntries || row.effects.entries === localBoth);
    if (!localProducer(row)) {
        out.text(" { ");
        if (mixed) {
            out.text("tsonic_runtime::sequence::prepare(");
            argumentsOf(out, tree, row);
            out.text(", |");
            argumentsOf(out, tree, row);
            out.text("| ");
        }
        if (row.effects.contract) {
            out.text("unsafe { tsonic_runtime::sequence::");
        } else {
            out.text("tsonic_runtime::sequence::");
        }
        out.text(row.effects.waits ? "async_sequence" : "sequence");
        out.text("(move |items| produce_");
        out.text(row.item.worker);
        out.text("(items");
        for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
            out.text(", ");
            out.text(binding(tree, tree.parameters.at(tree.parameters.item(row.inputs, i)).name));
        }
        out.text(row.effects.contract ? ")) }" : "))");
        out.text(mixed ? ") }" : " }");
        endImplementation(out, row);
    }
    const item = row.result.inner;
    if (item === null) {
        throw new Error("Missing producer item type");
    }
    out.line();
    out.text(row.effects.contract ? "pub(crate) async unsafe fn produce_" : "pub(crate) async fn produce_");
    out.text(row.item.worker);
    out.text("(items: tsonic_runtime::sequence::Items<'_, ");
    printType(out, tree, tree.types.at(item));
    out.text(">");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        out.text(", ");
        parameter(out, tree, tree.parameters.at(tree.parameters.item(row.inputs, i)));
    }
    out.text(") -> tsonic_runtime::task::Delivery<()> ");
    block(out, tree, row.body);
    if (mixed) {
        walker(out, tree, row);
    }
}

function argumentsOf(out: mut<Writer>, tree: Tree, row: Routine): void {
    out.text("Walk_");
    out.text(row.item.worker);
    out.text("(");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        out.text(binding(tree, tree.parameters.at(tree.parameters.item(row.inputs, i)).name));
        out.text(", ");
    }
    out.text(")");
}

function provided(out: mut<Writer>, tree: Tree, item: Item): boolean {
    const fault: borrow<Fault | null> = tree.fault;
    if (fault === null || !is<Struct | Enumeration>(item)) {
        return false;
    }
    const name = is<Struct>(item) ? item.name : item.name;
    if (!fault.supplies(name)) {
        return false;
    }
    out.text("#[allow(unused_imports)] pub use tsonic_runtime::fault::");
    out.text(name);
    out.text(";\n");
    return true;
}

function driverMain(out: mut<Writer>, item: Start): void {
    out.text("fn main() -> std::process::ExitCode {\n    tsonic_driver::application(");
    if (item.mode !== "future") {
        out.text("async { ");
    }
    if (item.mode === "task" && item.fails) {
        out.text("match ");
    } else if (item.mode !== "task" && item.mode !== "future" && item.fails) {
        out.text("tsonic_runtime::task::Delivery::from(");
    }
    out.text(item.module);
    out.text("::");
    out.text(item.name);
    out.text("()");
    if (item.mode === "task") {
        if (item.fails) {
            out.text(" { Ok(task) => task.wait().await, Err(error) => tsonic_runtime::task::Delivery::Failed(error) }");
        } else {
            out.text(".wait().await");
        }
    } else if (item.mode !== "future") {
        out.text(item.fails ? ")" : "; tsonic_runtime::task::Delivery::Delivered(())");
    }
    if (item.mode !== "future") {
        out.text(" }");
    }
    out.text(")\n}");
}

function start(out: mut<Writer>, item: Start): void {
    if (out.driver) {
        return driverMain(out, item);
    }
    out.text("fn main() -> std::process::ExitCode {");
    out.depth += 1;
    out.line();
    if (item.mode === "future") {
        out.text("tsonic_runtime::start::run_task(");
    } else if (item.mode === "task") {
        out.text("tsonic_runtime::start::run_task(async { ");
        if (item.fails) {
            out.text("match ");
        }
    } else {
        out.text(item.mode === "loop" ? "tsonic_runtime::start::run(|| { " : "tsonic_runtime::start::plain(|| { ");
    }
    out.text(item.module);
    out.text("::");
    out.text(item.name);
    if (item.mode === "future") {
        out.text("())");
    } else if (item.mode === "task") {
        if (item.fails) {
            out.text(
                "() { Ok(task) => task.wait().await, Err(error) => tsonic_runtime::task::Delivery::Failed(error) }",
            );
        } else {
            out.text("().wait().await");
        }
        out.text(" })");
    } else {
        out.text(item.fails ? "() })" : "(); Ok(()) })");
    }
    out.depth -= 1;
    out.line();
    out.text("}");
}

function endpoints(out: mut<Writer>, tree: Tree): void {
    out.text("#[derive(Clone)] pub enum IoPayload { ");
    if (tree.usage.file) {
        out.text(
            tree.usage.readsFile
                ? "File(std::sync::Arc<std::fs::File>), "
                : "File { _file: std::sync::Arc<std::fs::File> }, ",
        );
    }
    if (tree.usage.standard) {
        out.text("Standard(i32), ");
    }
    out.text("}");
    out.line();
    out.text("#[derive(Clone)] pub struct IoEndpoint(pub(crate) std::sync::Arc<std::sync::Mutex<Option<IoPayload>>>);");
    out.line();
    out.text(
        "impl PartialEq for IoEndpoint { fn eq(&self, other: &Self) -> bool { std::sync::Arc::ptr_eq(&self.0, &other.0) } }",
    );
    out.line();
}

export function printModule(tree: Tree, publicTypes: Tree | null): string {
    let out = new Writer();
    if (publicTypes !== null) {
        out.report = publicTypes.fault !== null;
        prelude(out, tree, publicTypes);
    }
    if (tree.endpoints) {
        endpoints(out, tree);
    }
    out.driver = tree.application;
    const driver = tree.driver;
    if (driver !== null) {
        printDriver(out, driver, tree.usage);
    }
    for (let i: uint32 = 0; i < tree.items.count(); i += 1) {
        const item = tree.items.row(i);
        if (provided(out, tree, item)) {
            continue;
        }
        if (is<StaticValue>(item)) {
            storage(out, tree, item);
        } else if (is<Notice>(item)) {
            out.text("// deprecated ");
            quote(out, item.subject);
            out.text(" ");
            quote(out, item.text);
        } else if (is<Pattern>(item)) {
            out.text("static PATTERN_");
            out.text(decimal(item.index));
            out.text(
                ": std::sync::LazyLock<tsonic_runtime::pattern::RegExp> = std::sync::LazyLock::new(|| tsonic_runtime::pattern::RegExp::literal(",
            );
            quote(out, item.text);
            out.text(item.lines ? ", true" : ", false");
            out.text(item.dotAll ? ", true" : ", false");
            out.text(item.fold ? ", true));" : ", false));");
        } else if (is<NativeAlias>(item)) {
            nativeAlias(out, tree, item);
        } else if (is<SliceView>(item)) {
            sliceView(out, tree, item);
        } else if (is<Trait>(item)) {
            trait(out, tree, item);
        } else if (is<Arrow>(item)) {
            arrowType(out, tree, item);
        } else if (is<Enumeration | LoanEnum>(item)) {
            enumeration(out, tree, item);
        } else if (is<Struct>(item)) {
            structure(out, tree, item);
        } else if (is<Module>(item)) {
            childModule(out, item);
        } else if (is<Start>(item)) {
            start(out, item);
        } else if (is<Export>(item)) {
            continue;
        } else if (item.effects.acknowledged) {
            boundary(out, tree, item, publicTypes !== null);
        } else {
            routine(out, tree, item);
        }
        out.line();
    }
    if (publicTypes !== null) {
        scope(out, tree, "");
        const fault: borrow<Fault | null> = publicTypes.fault;
        if (fault !== null) {
            out.text(ioFactory(fault));
        }
    }
    return out.finish();
}

// Only the crate root has native adapters. Keep those private, while
// preserving the original visibility of a routine containing an index.
function boundary(out: mut<Writer>, tree: Tree, row: Routine, native: boolean): void {
    out.text(native ? "mod ts0_native_" : "mod ts0_index_");
    out.text(row.item.worker);
    out.text(" {");
    out.depth += 1;
    out.line();
    if (native) {
        // A link can name a root provider or an absolute path.
        out.text("#[allow(unused_imports)] use super::*;");
        out.line();
    }
    routine(out, tree, row);
    out.depth -= 1;
    out.line();
    out.text("}");
    if (row.item.owner !== null && !row.effects.yields) {
        return;
    }
    out.line();
    out.text(native ? "use ts0_native_" : "pub use ts0_index_");
    out.text(row.item.worker);
    out.text("::*;");
}

function nativeAlias(out: mut<Writer>, tree: Tree, item: NativeAlias): void {
    typeSpelling(out, item.name);
    out.text("#[allow(dead_code)] pub type ");
    out.text(item.name);
    out.text(item.scoped ? "<'scope, 'env> = " : " = ");
    out.text(item.path);
    if (item.scoped) {
        out.text("<'scope, 'env>");
    }
    for (let i: uint32 = 0; i < item.args.count; i += 1) {
        out.text(i === 0 ? "<" : ", ");
        printType(out, tree, tree.types.at(tree.types.item(item.args, i)));
    }
    out.text(item.args.count === 0 ? ";" : ">;");
}

function exported(out: mut<Writer>, tree: Tree, item: Export, name: string): void {
    const row = item.boundary;
    if (row === null) {
        out.text("pub use crate::");
        out.text(item.module);
        out.text("::");
        out.text(item.name);
        out.text(" as ");
        out.text(name);
        out.text(";");
        return;
    }
    const gate = row.gate;
    const site = gate.site;
    const fails = site !== null || row.fails;
    functionSpelling(out, name);
    out.text("pub fn ");
    out.text(name);
    out.text(gate.mode !== "value" ? "<'a>(" : "(");
    for (let i: uint32 = 0; i < item.inputs.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        out.text("a");
        out.text(decimal(i));
        out.text(": ");
        printType(out, tree, tree.types.at(tree.types.item(item.inputs, i)));
    }
    out.text(") -> ");
    if (fails) {
        out.text("Result<");
    }
    if (gate.waits) {
        out.text("tsonic_runtime::task::Task<");
    } else if (gate.mode === "bound") {
        out.text("tsonic_runtime::Borrowed<'a, ");
    }
    if (!gate.waits && gate.release !== 0) {
        out.text("tsonic_runtime::Owned<");
    }
    printType(out, tree, row.output);
    if (!gate.waits && gate.release !== 0) {
        out.text(">");
    }
    if (gate.waits || gate.mode === "bound") {
        out.text(">");
    }
    if (fails) {
        out.text(", tsonic_runtime::Failure>");
    }
    out.text(" { ");
    if (site !== null) {
        out.text("tsonic_runtime::start::require(");
        quote(out, site);
        out.text(")?; ");
    }
    if (gate.waits) {
        out.text("tsonic_runtime::task::begin(");
    } else {
        out.text("let result = ");
    }
    if (gate.contract) {
        out.text("unsafe { ");
    }
    invokeEntry(out, tree, item);
    if (gate.contract) {
        out.text(" }");
    }
    if (gate.waits && site !== null) {
        taskResult(out, gate.release, site);
        out.text(" }");
        return;
    }
    out.text(row.fails ? "?; " : "; ");
    exportResult(out, row, fails);
}

function exportResult(out: mut<Writer>, row: Boundary, fails: boolean): void {
    const gate = row.gate;
    if (fails) {
        out.text("::core::result::Result::Ok(");
    }
    if (gate.mode === "bound") {
        out.text("unsafe { tsonic_runtime::Borrowed::bind(");
    }
    if (gate.mode === "optional") {
        out.text("result.map(|pointer| unsafe { pointer.as_ref() })");
    } else if (gate.mode === "loan") {
        out.text(row.changes ? "unsafe { &mut *result }" : "unsafe { &*result }");
    } else if (gate.release === 2) {
        out.text("tsonic_runtime::Owned::new(result, tsonic_runtime::TryRelease::try_release)");
    } else if (gate.release === 1) {
        out.text(
            "tsonic_runtime::Owned::new(result, |value| { tsonic_runtime::Release::release(value); ::core::result::Result::Ok(()) })",
        );
    } else {
        out.text("result");
    }
    if (gate.mode === "bound") {
        out.text(") }");
    }
    out.text(fails ? ") }" : " }");
}

function invokeEntry(out: mut<Writer>, tree: Tree, item: Export): void {
    out.text("crate::");
    out.text(item.module);
    out.text("::");
    out.text(item.name);
    out.text("(");
    for (let i: uint32 = 0; i < item.inputs.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        const type = tree.types.at(tree.types.item(item.inputs, i));
        const inner = type.inner;
        const change = type.name === "&mut" || type.name === "&'a mut";
        if (
            (change || type.name === "&" || type.name === "&'a") &&
            inner !== null &&
            tree.types.at(inner).name === "borrowed-local"
        ) {
            out.text("unsafe { a");
            out.text(decimal(i));
            out.text(change ? ".project_mut()" : ".project()");
            const itemType = tree.types.at(inner).inner;
            if (itemType !== null && tree.types.at(itemType).name === "tsonic_runtime::Owned") {
                out.text(change ? ".get_mut()" : ".get()");
            }
            out.text(" }");
            continue;
        }
        const bound = type.name === "tsonic_runtime::Borrowed" || type.name === "borrowed-local";
        const ownedValue =
            type.name === "tsonic_runtime::Owned" ||
            (bound && inner !== null && tree.types.at(inner).name === "tsonic_runtime::Owned");
        if (bound || ownedValue) {
            out.text("unsafe { ");
        }
        if (type.name === "copied-bound") {
            out.text("*");
        }
        out.text("a");
        out.text(decimal(i));
        if (type.name === "optional-ref" || type.name === "optional-bound") {
            out.text(".map(core::ptr::NonNull::from)");
        }
        if (bound) {
            out.text(".transfer()");
        }
        if (ownedValue) {
            out.text(".transfer()");
        }
        if (bound || ownedValue) {
            out.text(" }");
        }
    }
    out.text(")");
}

function storage(out: mut<Writer>, tree: Tree, row: StaticValue): void {
    out.text("pub(crate) static VALUE_");
    out.text(decimal(row.index));
    out.text(": ");
    if (row.lazy) {
        out.text("std::sync::LazyLock<");
    }
    if (row.fixed) {
        out.text("tsonic_runtime::Fixed<");
    }
    printType(out, tree, row.type);
    if (row.fixed) {
        out.text(">");
    }
    out.text(row.lazy ? "> = std::sync::LazyLock::new(|| " : " = ");
    if (row.fixed) {
        out.text("unsafe { tsonic_runtime::Fixed::new(");
    }
    out.access = row.fixed;
    expression(out, tree, row.value);
    out.access = false;
    if (row.fixed) {
        out.text(") }");
    }
    out.text(row.lazy ? ");" : ";");
}

function childModule(out: mut<Writer>, item: Module): void {
    functionSpelling(out, item.name);
    // Deprecation is for users of the public API. Internal helpers
    // must be able to construct and use the deprecated item.
    out.text("#[allow(deprecated)]");
    out.line();
    out.text('#[path = "');
    out.text(item.path);
    out.text('"] mod ');
    out.text(item.name);
    out.text(";");
}

// An author may export the same name from different source modules.
// Emit shared path prefixes once for both functions and types.
function scope(out: mut<Writer>, tree: Tree, prefix: string): void {
    let seen = new TextIndex(0xffff_fff0);
    let children = createList<string>();
    const size = unitLength(prefix);
    for (let i: uint32 = 0; i < tree.items.count() + tree.publicNames.count(); i += 1) {
        const item = i < tree.items.count() ? tree.items.row(i) : null;
        if (item !== null && !is<Export>(item)) {
            continue;
        }
        const index: uint32 = item === null ? i - tree.items.count() : 0;
        const path = item === null ? concat("types::", tree.publicNames.row(index).name) : item.alias;
        if (!startsAt(path, 0, prefix)) {
            continue;
        }
        const end = findUnits(path, "::", size);
        const name = sliceUnits(path, size, end === null ? unitLength(path) : end);
        if (name === null) {
            continue;
        }
        if (end !== null) {
            if (seen.lookup(name) === null) {
                seen.intern(name);
                appendRow(children, name);
            }
        } else {
            if (item !== null) {
                exported(out, tree, item, name);
            } else {
                const row = tree.publicNames.row(index);
                const representation = row.representation;
                if (representation !== null) {
                    typeSpelling(out, name);
                    out.text("pub type ");
                    out.text(name);
                    out.text(" = ");
                    printType(out, tree, representation);
                } else {
                    out.text("#[allow(deprecated)] pub use crate::tsonic_types::");
                    out.text(row.target);
                    out.text(" as ");
                    out.text(name);
                }
                out.text(";");
            }
            out.line();
        }
    }
    for (let i: uint32 = 0; i < rowCount(children); i += 1) {
        const child = rowAt(children, i);
        functionSpelling(out, child);
        out.text("pub mod ");
        out.text(child);
        out.text(" {");
        out.depth += 1;
        out.line();
        scope(out, tree, concat(prefix, concat(child, "::")));
        out.depth -= 1;
        out.line();
        out.text("}");
        out.line();
    }
}

function nonAscii(name: string): boolean {
    for (let i: uint32 = 0; i < unitLength(name); i += 1) {
        const c = scalarAt(name, i);
        if (c !== null && c >= 128) {
            return true;
        }
    }
    return false;
}

export function unicodeModule(tree: Tree): boolean {
    for (let i: uint32 = 0; i < tree.fields.count(); i += 1) {
        if (nonAscii(tree.fields.row(i))) {
            return true;
        }
    }
    for (let i: uint32 = 0; i < tree.bindings.count(); i += 1) {
        const name = tree.bindings.row(i).local;
        if (name !== null && nonAscii(name.word)) {
            return true;
        }
    }
    for (let i: uint32 = 0; i < tree.items.count(); i += 1) {
        const item = tree.items.row(i);
        if (is<Routine>(item) && nonAscii(item.item.name)) {
            return true;
        }
        if (is<Struct>(item) && nonAscii(item.name)) {
            return true;
        }
        if (is<NativeAlias>(item) && nonAscii(item.name)) {
            return true;
        }
    }
    return false;
}

function unicodeExports(tree: Tree, types: Tree): boolean {
    if (tree.unicodeModule || unicodeModule(types)) {
        return true;
    }
    for (let i: uint32 = 0; i < tree.items.count(); i += 1) {
        const item = tree.items.row(i);
        if (is<Export>(item) && nonAscii(item.alias)) {
            return true;
        }
        if (is<Module>(item) && nonAscii(item.name)) {
            return true;
        }
    }
    for (let i: uint32 = 0; i < tree.publicNames.count(); i += 1) {
        if (nonAscii(tree.publicNames.row(i).name)) {
            return true;
        }
    }
    return false;
}

function prelude(out: mut<Writer>, tree: Tree, types: Tree): void {
    // rustc ignores this lint on individual items. Keep authored names
    // from scripts outside the Unicode general security profile.
    if (unicodeExports(tree, types)) {
        out.text("#![allow(uncommon_codepoints)]");
        out.line();
    }
    out.text("#![deny(unsafe_op_in_unsafe_fn)]");
    out.line();
}
