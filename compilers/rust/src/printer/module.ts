import { Id } from "@base/identity/id";
import type { Binding } from "../tree/binding.js";
import { Parts } from "./imports.js";
import { Authored, RustFile, RustVariant } from "./files.js";
import { Error, is, move, type mut, type owned, type uint32 } from "@platform/core";
import { arrowType, generics, parameter, printType, published, renderType } from "./types.js";
import { queues } from "./release/work.js";
import { driverModule } from "./driver.js";
import { binding, functionSpelling, lifetimeArguments, lifetimeName, typeSpelling } from "./names.js";
import { TextIndex } from "@base/text/text-index";
import { type List, appendRow, createList, replaceRow, rowAt, rowCount } from "@platform/list";
import { findUnits, scalarAt, sliceUnits, startsAt, unitLength } from "@platform/strings";
import { concat, decimal } from "../platform/format.js";
import { enumeration } from "./enum.js";
import { attributes, exportName } from "./attributes.js";
import { quote } from "./words.js";
import { expression } from "./code.js";
import {
    Arrow,
    type Boundary,
    Enumeration,
    Export,
    LoanEnum,
    Module,
    NativeAlias,
    Notice,
    SliceView,
    Start,
    StaticValue,
    Struct,
    ThreadImplementation,
    Trait,
} from "../tree/item.js";
import { Routine } from "../tree/routine.js";
import type { Tree } from "../tree/tree.js";
import { sliceView, structure, threadImplementation, trait } from "./struct.js";
import { Statements, block, routineBlock, sequence } from "./statement.js";
import type { Block } from "../tree/block.js";
import { NestedBlocks, Writer } from "./writer.js";
import type { Type } from "../tree/type.js";

function selfLoan(type: Type): string {
    return type.bound && type.address ? concat("&", concat(lifetimeName(type.letter), " ")) : "&";
}

function ownerNames(tree: Tree, row: Routine, name: uint32): boolean {
    const names = row.ownerNames;
    for (let i: uint32 = 0; names !== null && i < row.ownerLifetimes; i += 1) {
        if (tree.lifetimes.at(names + i) === name) {
            return true;
        }
    }
    return false;
}

// The lifetimes that the implementation declares, or those that it gives to its type.
function ownerLifetimes(tree: Tree, row: Routine, declares: boolean): string {
    const names = row.ownerNames;
    if (names === null) {
        return declares ? "" : lifetimeArguments(row.ownerLifetimes, "'_");
    }
    let result = "";
    const count = declares ? row.result.declared : row.ownerLifetimes;
    for (let i: uint32 = 0; i < count; i += 1) {
        const name = declares ? i + 1 : tree.lifetimes.at(names + i);
        if (!declares || ownerNames(tree, row, name)) {
            result = concat(result, concat(result === "" ? "<" : ", ", lifetimeName(name)));
        }
    }
    return concat(result, ">");
}

// The function declares what its implementation does not declare.
function routineLifetimes(tree: Tree, row: Routine): string {
    let result = row.scoped ? "<'scope" : row.outlives ? "<'scope, 'env: 'scope" : "";
    for (let name: uint32 = 1; row.result.bound && name <= row.result.declared; name += 1) {
        if (!ownerNames(tree, row, name)) {
            result = concat(result, concat(result === "" ? "<" : ", ", lifetimeName(name)));
        }
    }
    return result === "" ? "" : concat(result, ">");
}

function routine(out: mut<Writer>, tree: Tree, row: Routine): void {
    const owner = row.item.owner;
    if (owner === null) {
        out.bind(row.item.name);
    }
    if (owner !== null) {
        out.text("impl");
        out.text(ownerLifetimes(tree, row, true));
        out.text(" ");
        out.path(concat("crate::", owner));
        out.text(ownerLifetimes(tree, row, false));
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
    if (row.effects.waits && !row.effects.yields && row.prefix === null && !row.ready) {
        out.text("async ");
    }
    out.text("fn ");
    out.text(row.item.name);
    out.text(routineLifetimes(tree, row));
    out.text("(");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        const input = tree.parameters.at(tree.parameters.item(row.inputs, i));
        if (tree.receiver(input.name)) {
            out.text(
                input.type.name === "&"
                    ? concat(selfLoan(input.type), "self")
                    : input.type.name === "&mut"
                      ? concat(selfLoan(input.type), "mut self")
                      : tree.mutable(input.name)
                        ? "mut self"
                        : "self",
            );
        } else if (row.hasExecutor && i + 1 === row.inputs.count) {
            out.callerName = binding(tree, input.name);
            out.beginExecutor();
            out.text(": ");
            printType(out, tree, input.type);
        } else {
            parameter(out, tree, input);
        }
    }
    const task = row.effects.waits && !row.effects.yields;
    const prefix = row.prefix;
    const unit =
        row.result.name === "()" && !row.effects.fails && !row.effects.waits && !row.effects.yields && prefix === null;
    out.text(unit ? ")" : ") -> ");
    if (prefix !== null || row.ready) {
        out.text("impl ");
        out.path("core::future::Future");
        out.text("<Output = ");
    }
    if (task) {
        out.path("tsonic_runtime::task::Delivery");
        out.text("<");
    } else if (row.effects.fails) {
        out.text("Result<");
    }
    if (!unit) {
        printType(out, tree, row.result);
    }
    if (task) {
        out.text(">");
    } else if (row.effects.fails) {
        out.text(", ");
        out.path("tsonic_runtime::Failure");
        out.text(">");
    }
    if (prefix !== null || row.ready) {
        out.text("> + 'static + use<>");
    }
    if (row.effects.yields) {
        producer(out, tree, row);
    } else {
        out.text(" ");
        out.ownsExecutor = row.hasExecutor && row.effects.waits;
        if (row.ready) {
            readyTask(out, tree, row);
        } else if (prefix === null) {
            routineBlock(out, tree, row.body, unit);
        } else {
            splitTask(out, tree, row, prefix);
        }
        out.ownsExecutor = false;
        endImplementation(out, row);
    }
    if (row.hasExecutor) {
        out.endExecutor();
    }
    out.callerName = "executor";
    if (symbol !== null) {
        fixedExport(out, tree, row, symbol);
    }
}

// A task that never waits: its body runs at the call while the caller's loans live, and only the delivery is kept.
function readyTask(out: mut<Writer>, tree: Tree, row: Routine): void {
    out.text("{");
    out.depth += 1;
    out.line();
    out.path("core::future::ready");
    out.text("('ready: ");
    out.inReady = true;
    block(out, tree, row.body);
    out.inReady = false;
    out.text(")");
    out.depth -= 1;
    out.line();
    out.text("}");
}

function splitTask(out: mut<Writer>, tree: Tree, row: Routine, prefix: Block): void {
    out.text("{");
    out.depth += 1;
    out.line();
    if (row.prefixExits) {
        out.text("let ts0_next = 'prefix: {");
        out.depth += 1;
        out.line();
    }
    out.inPrefix = true;
    sequence(out, tree, prefix);
    out.inPrefix = false;
    if (row.prefixExits) {
        out.path("core::ops::ControlFlow::Continue");
        out.text("(");
    }
    out.text("async move ");
    block(out, tree, row.body);
    if (row.prefixExits) {
        out.text(")");
        out.depth -= 1;
        out.line();
        out.text("};");
        out.line();
        out.text("async move { match ts0_next {");
        out.depth += 1;
        out.line();
        out.path("core::ops::ControlFlow::Break");
        out.text("(ready) => ready,");
        out.line();
        out.path("core::ops::ControlFlow::Continue");
        out.text("(next) => next.await,");
        out.depth -= 1;
        out.line();
        out.text("} }");
    }
    out.depth -= 1;
    out.line();
    out.text("}");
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
    const qualified = out.qualified;
    out.qualified = true;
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
    out.qualified = qualified;
}

// Both storage forms enter the very same future. Only the adapter
// returning an independent sequence needs a type-erased allocation.
function producer(out: mut<Writer>, tree: Tree, row: Routine): void {
    out.text(" { ");
    if (row.hasExecutor) {
        out.text("let ");
        out.executorName();
        out.text(" = ");
        out.executorName();
        out.text(".clone(); ");
    }
    out.path(row.effects.waits ? "tsonic_runtime::sequence::async_sequence" : "tsonic_runtime::sequence::sequence");
    out.text("(move |ts0_items| produce_");
    out.text(row.item.worker);
    out.text("(ts0_items");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        out.text(", ");
        if (row.hasExecutor && i + 1 === row.inputs.count) {
            out.executorName();
        } else {
            out.text(binding(tree, tree.parameters.at(tree.parameters.item(row.inputs, i)).name));
        }
    }
    out.text("))");
    out.text(" }");
    endImplementation(out, row);
    if (row.hasExecutor) {
        out.endExecutor();
    }
    const item = row.result.inner;
    if (item === null) {
        throw new Error("Missing producer item type");
    }
    out.line();
    out.text("pub(crate) async fn produce_");
    out.text(row.item.worker);
    out.text(generics(row.result));
    out.text("(ts0_items: ");
    out.path("tsonic_runtime::sequence::Items");
    out.text("<'_, ");
    printType(out, tree, tree.types.at(item));
    out.text(">");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        out.text(", ");
        const input = tree.parameters.at(tree.parameters.item(row.inputs, i));
        if (row.hasExecutor && i + 1 === row.inputs.count) {
            out.beginExecutor();
            out.text(": ");
            const owner = input.type.inner;
            if (owner === null) {
                throw new Error("Missing producer executor type");
            }
            printType(out, tree, tree.types.at(owner));
        } else {
            parameter(out, tree, input);
        }
    }
    out.text(") -> ");
    out.path("tsonic_runtime::task::Delivery");
    out.text("<()> ");
    out.ownsExecutor = row.hasExecutor;
    block(out, tree, row.body);
    out.ownsExecutor = false;
}

function start(out: mut<Writer>, item: Start): void {
    out.text("fn main() -> ");
    out.path("std::process::ExitCode");
    out.text(" {");
    out.depth += 1;
    out.line();
    out.path("tsonic_runtime::start::plain");
    out.text("(|| { ");
    out.text(item.module);
    out.text("::");
    out.text(item.name);
    out.text(item.fails ? "() })" : "(); Ok(()) })");
    out.depth -= 1;
    out.line();
    out.text("}");
}

export function requiresBoundary(tree: Tree): boolean {
    if (tree.moduleBoundary) {
        return true;
    }
    for (let i: uint32 = 0; i < tree.items.count(); i += 1) {
        const item = tree.items.row(i);
        if (is<Routine>(item) && item.effects.acknowledged) {
            return true;
        }
    }
    for (let i: uint32 = 0; i < tree.attributes.count(); i += 1) {
        if (tree.attributes.row(i).name === "cname") {
            return true;
        }
    }
    return false;
}

export class Draft {
    readonly prefix: string;
    private readonly path: string;
    private readonly header: string;
    private readonly body: Parts;
    private variants: List<RustVariant>;
    private statics: List<string>;
    private authored: List<Authored>;

    constructor(
        prefix: string,
        path: string,
        header: string,
        body: owned<Parts>,
        variants: owned<List<RustVariant>>,
        statics: owned<List<string>>,
        authored: owned<List<Authored>>,
    ) {
        this.prefix = prefix;
        this.path = path;
        this.header = header;
        this.body = move(body);
        this.variants = move(variants);
        this.statics = move(statics);
        this.authored = move(authored);
    }

    finish(this: owned<Draft>, tail: Parts | null): RustFile {
        const output = this.body.render(this.prefix, this.header, tail);
        if (output.lines !== 0) {
            for (let i: uint32 = 0; i < rowCount(this.authored); i += 1) {
                const row = rowAt(this.authored, i);
                const shifted = new Authored(row.line + output.lines, row.word, row.declaration, row.write);
                replaceRow(this.authored, i, move(shifted));
            }
        }
        const emptyVariants = createList<RustVariant>();
        const variants = move(this.variants);
        this.variants = move(emptyVariants);
        const emptyStatics = createList<string>();
        const statics = move(this.statics);
        this.statics = move(emptyStatics);
        const emptyAuthored = createList<Authored>();
        const authored = move(this.authored);
        this.authored = move(emptyAuthored);
        return new RustFile(this.path, output.text, move(variants), move(statics), move(authored));
    }
}

export function definitions(
    draft: owned<Draft>,
    tree: Tree,
    rows: List<Struct | NativeAlias | Trait | SliceView>,
): RustFile {
    if (rowCount(rows) === 0) {
        return move(draft).finish(null);
    }
    const prefix = draft.prefix;
    const statements = new Statements();
    const blocks = new NestedBlocks(statements);
    let out = new Writer(blocks);
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const row = rowAt(rows, i);
        if (is<Struct>(row)) {
            if (!tree.usage.names(concat(prefix, row.name))) {
                continue;
            }
            out.line();
            out.bind(row.name);
            structure(out, tree, row);
        } else if (is<Trait>(row)) {
            out.bind(row.name);
            trait(out, tree, row);
        } else if (is<SliceView>(row)) {
            sliceView(out, tree, row);
        } else {
            out.bind(row.name);
            nativeAlias(out, tree, row);
        }
        out.line();
    }
    return move(draft).finish(out.parts);
}

export function printModule(tree: Tree, publicTypes: Tree | null, path: string, prefix: string, root: Tree): Draft {
    let variants = createList<RustVariant>();
    let statics = createList<string>();
    const statements = new Statements();
    const blocks = new NestedBlocks(statements);
    let out = new Writer(blocks);
    if (!requiresBoundary(tree)) {
        out.text("#![forbid(unsafe_code)]");
        out.line();
    }
    if (publicTypes !== null) {
        prelude(out, tree, publicTypes);
    }
    const header = out.finish();
    out.parts = new Parts();
    for (let i: uint32 = 0; i < tree.bindings.count(); i += 1) {
        const id = new Id<Binding>(i);
        if (!tree.inlined(id) && !tree.unusedPart(id)) {
            out.parts.shadow(binding(tree, id));
        }
    }
    queues(out, tree);
    const calls = tree.driver;
    if (calls !== null) {
        out.qualified = true;
        driverModule(out, tree, calls);
        out.qualified = false;
    }
    for (let i: uint32 = 0; i < tree.items.count(); i += 1) {
        const item = tree.items.row(i);
        if (is<ThreadImplementation>(item)) {
            continue;
        }
        if (is<Routine>(item) && out.lineNumber > 1) {
            out.line();
        }
        if (is<StaticValue>(item)) {
            const name = concat(prefix, concat("VALUE_", decimal(item.index)));
            if (!item.local && !tree.usage.names(concat("crate::", name))) {
                continue;
            }
            out.bind(concat("VALUE_", decimal(item.index)));
            storage(out, tree, item);
            if (item.lazy) {
                appendRow(statics, name);
            }
        } else if (is<Notice>(item)) {
            out.text("// deprecated ");
            quote(out, item.subject);
            out.text(" ");
            quote(out, item.text);
        } else if (is<NativeAlias>(item)) {
            out.bind(item.name);
            nativeAlias(out, tree, item);
        } else if (is<SliceView>(item)) {
            sliceView(out, tree, item);
        } else if (is<Trait>(item)) {
            out.bind(item.name);
            trait(out, tree, item);
        } else if (is<Arrow>(item)) {
            out.bind(item.name);
            arrowType(out, tree, item);
        } else if (is<Enumeration | LoanEnum>(item)) {
            const path = concat("crate::", concat(prefix, is<Enumeration>(item) ? item.name : item.name));
            if (!tree.usage.names(path)) {
                continue;
            }
            out.bind(is<Enumeration>(item) ? item.name : item.name);
            enumeration(out, tree, item);
            const owner = published(root, path);
            const arms = is<Enumeration>(item) ? item.arms : item.arms;
            for (let j: uint32 = 0; j < arms.count; j += 1) {
                const arm = tree.variants.at(tree.variants.item(arms, j));
                let payload = new Writer(blocks);
                printType(payload, tree, arm.type);
                appendRow(variants, new RustVariant(owner, arm.name, payload.finish()));
            }
        } else if (is<Struct>(item)) {
            if (!tree.usage.names(concat("crate::", concat(prefix, item.name)))) {
                continue;
            }
            out.bind(item.name);
            structure(out, tree, item);
        } else if (is<Module>(item)) {
            out.bind(item.name);
            childModule(out, item);
        } else if (is<Start>(item)) {
            start(out, item);
        } else if (is<Export>(item)) {
            continue;
        } else if (item.effects.acknowledged) {
            out.qualified = true;
            boundary(out, tree, item, publicTypes !== null);
            out.qualified = false;
        } else {
            routine(out, tree, item);
        }
        out.line();
    }
    if (publicTypes !== null) {
        scope(out, tree, "");
    }
    const empty = createList<Authored>();
    const authored = move(out.authored);
    out.authored = move(empty);
    const rest = new Parts();
    const body = move(out.parts);
    out.parts = move(rest);
    return new Draft(
        concat("crate::", prefix),
        path,
        header,
        move(body),
        move(variants),
        move(statics),
        move(authored),
    );
}

// The implementations that classes promise stand apart from their structs,
// so every other file keeps the lint against unsafe code.
export function printThreads(tree: Tree, path: string): RustFile | null {
    const statements = new Statements();
    const blocks = new NestedBlocks(statements);
    let out = new Writer(blocks);
    let any = false;
    for (let i: uint32 = 0; i < tree.items.count(); i += 1) {
        const item = tree.items.row(i);
        if (is<ThreadImplementation>(item) && tree.usage.names(item.name)) {
            threadImplementation(out, tree, item);
            any = true;
        }
    }
    if (!any) {
        return null;
    }
    const authored = createList<Authored>();
    const output = out.parts.render("crate::tsonic_threads::", "", null);
    return new RustFile(path, output.text, createList<RustVariant>(), createList<string>(), move(authored));
}

// Only the crate root has native adapters. Keep those private, while
// preserving the visibility of a routine with an acknowledged operation.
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
    const lifetime = item.scoped ? "'scope, 'env" : item.lifetime ? "'a" : "";
    if (lifetime !== "") {
        out.text(concat("<", concat(lifetime, ">")));
    }
    out.text(" = ");
    out.text(item.path);
    if (lifetime !== "" || item.args.count !== 0) {
        out.text("<");
        out.text(lifetime);
        for (let i: uint32 = 0; i < item.args.count; i += 1) {
            if (lifetime !== "" || i !== 0) {
                out.text(", ");
            }
            renderType(out, tree, tree.types.at(tree.types.item(item.args, i)), item.lifetime);
        }
        out.text(">");
    }
    out.text(";");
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
    const fails = gate.waits || row.fails;
    functionSpelling(out, name);
    out.text("pub fn ");
    out.text(name);
    out.text(gate.mode === "value" ? "(" : concat(generics(row.output), "("));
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
        out.path("tsonic_runtime::task::Task");
        out.text("<");
    } else if (gate.mode === "bound") {
        out.path("tsonic_runtime::Borrowed");
        out.text("<'a, ");
    }
    printType(out, tree, row.output);
    if (gate.waits || gate.mode === "bound") {
        out.text(">");
    }
    if (fails) {
        out.text(", ");
        out.path("tsonic_runtime::Failure");
        out.text(">");
    }
    out.text(" { ");
    if (gate.waits) {
        return waitingEntry(out, tree, item, gate.release);
    }
    out.text("let result = ");
    invokeEntry(out, tree, item);
    out.text(row.fails ? "?; " : "; ");
    exportResult(out, row, fails, executorArgument(item));
}

// A wrapper takes the executor as its last input.
function executorArgument(item: Export): string {
    return concat("a", decimal(item.inputs.count - 1));
}

// The task of a waiting entry delivers a value with an end in its owner. The conversion is a part of the same future.
function waitingEntry(out: mut<Writer>, tree: Tree, item: Export, release: uint32): void {
    if (release === 0) {
        out.path("tsonic_runtime::task::started");
        out.text("(");
        invokeEntry(out, tree, item);
        return out.text(", |_| Ok(())) }");
    }
    out.text("let task = ");
    invokeEntry(out, tree, item);
    if (release === 3) {
        out.text(concat("; let executor = ", concat(executorArgument(item), ".clone()")));
    }
    out.text("; ");
    out.path("tsonic_runtime::task::started");
    out.text("(async move { match task.await { ");
    out.path("tsonic_runtime::task::Delivery::Delivered");
    out.text("(result) => ");
    out.path("tsonic_runtime::task::Delivery::Delivered");
    out.text("(");
    ownedResult(out, release, "executor");
    out.text("), ");
    out.path("tsonic_runtime::task::Delivery::Failed");
    out.text("(error) => ");
    out.path("tsonic_runtime::task::Delivery::Failed");
    out.text("(error), ");
    out.path("tsonic_runtime::task::Delivery::Closed");
    out.text("(end) => ");
    out.path("tsonic_runtime::task::Delivery::Closed");
    out.text("(end) } }, ");
    out.path(release === 3 ? "tsonic_runtime::OwnedWith::release" : "tsonic_runtime::Owned::release");
    out.text(") }");
}

function ownedResult(out: mut<Writer>, release: uint32, executor: string): void {
    if (release === 3) {
        out.path("tsonic_runtime::OwnedWith::new");
        out.text(concat("(result, ", concat(executor, ")")));
    } else if (release === 2) {
        out.path("tsonic_runtime::Owned::new");
        out.text("(result, ");
        out.path("tsonic_runtime::TryRelease::try_release");
        out.text(")");
    } else if (release === 1) {
        out.path("tsonic_runtime::Owned::new");
        out.text("(result, |value| { ");
        out.path("tsonic_runtime::Release::release");
        out.text("(value); ::core::result::Result::Ok(()) })");
    } else {
        out.text("result");
    }
}

function exportResult(out: mut<Writer>, row: Boundary, fails: boolean, executor: string): void {
    const gate = row.gate;
    if (fails) {
        out.text("::core::result::Result::Ok(");
    }
    if (gate.mode === "bound") {
        out.path("tsonic_runtime::Borrowed::bind");
        out.text("(");
    }
    ownedResult(out, gate.release, concat(executor, ".clone()"));
    if (gate.mode === "bound") {
        out.text(")");
    }
    out.text(fails ? ") }" : " }");
}

function ownedValue(type: Type): boolean {
    return type.name === "tsonic_runtime::Owned" || type.name === "tsonic_runtime::OwnedWith";
}

function invokeEntry(out: mut<Writer>, tree: Tree, item: Export): void {
    out.text("crate::");
    out.text(item.module);
    out.text("::");
    out.text(item.name);
    out.text("(");
    const boundary = item.boundary;
    // Only the end of the result takes the executor here, not the function.
    const kept: uint32 = boundary !== null && boundary.gate.release === 3 && !boundary.executor ? 1 : 0;
    for (let i: uint32 = 0; i + kept < item.inputs.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        const type = tree.types.at(tree.types.item(item.inputs, i));
        const inner = type.inner;
        if (boundary !== null && boundary.executor && boundary.gate.waits && i + 1 === item.inputs.count) {
            out.text("a");
            out.text(decimal(i));
            out.text(".clone()");
            continue;
        }
        const change = type.name === "&mut" || type.name === "&'a mut";
        if (
            (change || type.name === "&" || type.name === "&'a") &&
            inner !== null &&
            tree.types.at(inner).name === "borrowed-local"
        ) {
            out.text("a");
            out.text(decimal(i));
            out.text(change ? ".project_mut()" : ".project()");
            const itemType = tree.types.at(inner).inner;
            if (itemType !== null && ownedValue(tree.types.at(itemType))) {
                out.text(change ? ".get_mut()" : ".get()");
            }
            continue;
        }
        const bound = type.name === "tsonic_runtime::Borrowed" || type.name === "borrowed-local";
        const held = ownedValue(type) || (bound && inner !== null && ownedValue(tree.types.at(inner)));
        if (type.name === "copied-bound") {
            out.text("*");
        }
        out.text("a");
        out.text(decimal(i));
        if (bound) {
            out.text(".transfer()");
        }
        if (held) {
            out.text(".transfer()");
        }
    }
    out.text(")");
}

function storage(out: mut<Writer>, tree: Tree, row: StaticValue): void {
    // A test that the compiler decided can have been the only reader.
    out.text("#[allow(dead_code)]");
    out.line();
    out.text(row.constant ? "pub(crate) const VALUE_" : "pub(crate) static VALUE_");
    out.text(decimal(row.index));
    out.text(": ");
    if (row.lazy) {
        out.path("std::sync::LazyLock");
        out.text("<");
    }
    printType(out, tree, row.type);
    if (row.lazy) {
        out.text("> = ");
        out.path("std::sync::LazyLock::new");
        out.text("(|| ");
    } else {
        out.text(" = ");
    }
    expression(out, tree, row.value);
    out.text(row.lazy ? ");" : ";");
}

function childModule(out: mut<Writer>, item: Module): void {
    functionSpelling(out, item.name);
    // Deprecation is for users of the public API. Internal helpers
    // must be able to construct and use the deprecated item.
    out.text("#[allow(deprecated)]");
    out.line();
    out.text("#[path = ");
    quote(out, item.path);
    out.text("] mod ");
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
            if (prefix === "") {
                out.bind(name);
            }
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
                    out.text("#[allow(deprecated)] pub use ");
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
        if (prefix === "") {
            out.bind(child);
        }
        out.text("pub mod ");
        out.text(child);
        out.text(" {");
        out.depth += 1;
        out.line();
        const qualified = out.qualified;
        out.qualified = true;
        scope(out, tree, concat(prefix, concat(child, "::")));
        out.qualified = qualified;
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
    if (tree.usesAlloc || types.usesAlloc) {
        out.text("extern crate alloc;");
        out.line();
    }
}
