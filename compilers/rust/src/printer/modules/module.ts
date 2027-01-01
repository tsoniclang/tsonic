import { BoundGate, ValueGate } from "../../tree/choices.js";
import { Routines } from "./routines.js";
import { directories } from "./directories.js";
import { Id } from "@base/identity/id";
import type { Binding } from "../../tree/binding.js";
import { Parts, type ImportNames } from "./imports.js";
import { Authored, RustFile, RustVariant } from "../files.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "@platform/core";
import {
    argumentsOf,
    typeParameters,
    arrowType,
    generics,
    inputType,
    printType,
    published,
    renderType,
} from "../types.js";
import { queues } from "../release/work.js";
import { driverModule } from "../driver.js";
import { binding, declarationSite, lifetimePrefix } from "../names.js";
import { TextIndex } from "@base/text/text-index";
import { type List, appendRow, createList, rowAt, rowCount } from "@platform/list";
import { findUnits, scalarAt, sliceUnits, startsAt, unitLength } from "@platform/strings";
import { concat, decimal } from "../../platform/format.js";
import { enumeration } from "../enum.js";
import { quote } from "../words.js";
import { expression } from "../code.js";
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
    StructEnd,
    ThreadImplementation,
    Trait,
} from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import type { Tree } from "../../tree/tree.js";
import { releaseImpl, sliceView, structure, threadImplementation, trait } from "../struct.js";
import { Statements } from "../statement.js";
import { NestedBlocks, Writer } from "../writer.js";
import type { Type } from "../../tree/type.js";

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
    body: Parts;
    variants: List<RustVariant>;
    statics: List<string>;

    constructor(prefix: owned<string>, path: owned<string>, header: owned<string>) {
        this.prefix = prefix;
        this.path = path;
        this.header = header;
        this.body = new Parts();
        this.variants = createList<RustVariant>();
        this.statics = createList<string>();
    }

    finish(this: owned<Draft>, tail: owned<Parts | null>, scopes: ImportNames): RustFile {
        let output = this.body.render(this.prefix, this.header, move(tail), scopes);
        const emptyVariants = createList<RustVariant>();
        const variants = move(this.variants);
        this.variants = move(emptyVariants);
        const emptyStatics = createList<string>();
        const statics = move(this.statics);
        this.statics = move(emptyStatics);
        const emptyAuthored = createList<Authored>();
        const authored = move(output.authored);
        output.authored = move(emptyAuthored);
        return new RustFile(this.path, output.text, move(variants), move(statics), move(authored));
    }
}

export function definitions(
    draft: owned<Draft>,
    tree: Tree,
    rows: List<Struct | StructEnd | NativeAlias | Trait | SliceView | StaticValue>,
    scopes: ImportNames,
    children: List<Module>,
): RustFile {
    if (rowCount(rows) === 0 && rowCount(children) === 0) {
        return move(draft).finish(null, scopes);
    }
    const prefix: borrow<string> = draft.prefix;
    const statements = new Statements();
    const blocks = new NestedBlocks(statements);
    let out = new Writer(blocks);
    if (rowCount(children) !== 0) {
        out.line();
        directories(out, children, false);
        out.line();
    }
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const row = rowAt(rows, i);
        if (is<Struct>(row)) {
            if (!tree.usage.names(concat(prefix, row.name))) {
                continue;
            }
            out.line();
            out.bind(row.name);
            structure(out, tree, row);
        } else if (is<StructEnd>(row)) {
            if (tree.usage.names(concat(prefix, row.name))) {
                releaseImpl(out, tree, row);
            }
        } else if (is<StaticValue>(row)) {
            if (!tree.usage.names(concat(prefix, row.name))) {
                continue;
            }
            out.bind(row.name);
            storage(out, tree, row);
            if (row.lazy) {
                appendRow(draft.statics, concat(sliceUnits(prefix, 7, unitLength(prefix)) ?? prefix, row.name));
            }
        } else if (is<Trait>(row)) {
            out.bind(row.name);
            trait(out, tree, row);
        } else if (is<SliceView>(row)) {
            sliceView(out, tree, row);
        } else {
            if (row.applicationLifetimes !== null && !tree.usage.names(concat(prefix, row.name))) {
                continue;
            }
            out.bind(row.name);
            nativeAlias(out, tree, row);
        }
        out.line();
    }
    return move(draft).finish(move(out).release(), scopes);
}

function moduleDeclarations(out: mut<Writer>, tree: Tree): void {
    let modules = createList<Module>();
    for (let j: uint32 = 0; j < tree.items.count(); j += 1) {
        const child = tree.items.row(j);
        if (is<Module>(child)) {
            appendRow(modules, child);
        }
    }
    directories(out, modules, true);
}

// The types file may also contain source records and tagged choices.
// Only a file consisting entirely of generated support has its own lint scope.
function authoredTypes(tree: Tree, prefix: string): boolean {
    for (let i: uint32 = 0; i < tree.items.count(); i += 1) {
        const item = tree.items.row(i);
        if (is<Enumeration | LoanEnum>(item)) {
            const word: borrow<string> = is<Enumeration>(item) ? item.name : item.name;
            if (tree.usage.names(concat("crate::", concat(prefix, word)))) {
                return true;
            }
        } else if (
            is<Struct>(item) &&
            item.form.authored &&
            tree.usage.names(concat("crate::", concat(prefix, item.name)))
        ) {
            return true;
        }
    }
    return false;
}

export function printModule(tree: Tree, publicTypes: Tree | null, path: string, prefix: string, root: Tree): Draft {
    const statements = new Statements();
    const blocks = new NestedBlocks(statements);
    let out = new Writer(blocks);
    if (!requiresBoundary(tree)) {
        out.text("#![forbid(unsafe_code)]");
        out.line();
    }
    if (publicTypes !== null) {
        prelude(out, tree, publicTypes);
    } else if (prefix === "tsonic_types::" && !authoredTypes(tree, prefix)) {
        out.text("#![warn(dead_code)]");
        out.line();
    }
    let draft = new Draft(concat("crate::", prefix), path, out.finish());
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
    const routines = new Routines(tree);
    let modulesWritten = false;
    for (let i: uint32 = 0; i < tree.items.count(); i += 1) {
        const item = tree.items.row(i);
        if (is<ThreadImplementation>(item) || routines.member(i)) {
            continue;
        }
        if (is<Routine>(item) && out.lineNumber > 1) {
            out.line();
        }
        if (is<StaticValue>(item)) {
            const name = concat(prefix, item.name);
            if (!item.local && !tree.usage.names(concat("crate::", name))) {
                continue;
            }
            out.bind(item.name);
            storage(out, tree, item);
            if (item.lazy) {
                appendRow(draft.statics, name);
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
                appendRow(draft.variants, new RustVariant(owner, arm.name, payload.finish()));
            }
        } else if (is<Struct>(item)) {
            if (!tree.usage.names(concat("crate::", concat(prefix, item.name)))) {
                continue;
            }
            out.bind(item.name);
            structure(out, tree, item);
        } else if (is<StructEnd>(item)) {
            if (tree.usage.names(concat("crate::", concat(prefix, item.name)))) {
                releaseImpl(out, tree, item);
            }
        } else if (is<Module>(item)) {
            if (modulesWritten) {
                continue;
            }
            moduleDeclarations(out, tree);
            modulesWritten = true;
        } else if (is<Start>(item)) {
            start(out, item);
        } else if (is<Export>(item)) {
            continue;
        } else if (item.effects.acknowledged) {
            out.qualified = true;
            boundary(out, tree, publicTypes !== null, routines, i);
            out.qualified = false;
        } else {
            routines.write(out, tree, i, item);
        }
        out.line();
    }
    if (publicTypes !== null) {
        scope(out, tree, "");
    }
    const rest = new Parts();
    const body = move(out.parts);
    out.parts = move(rest);
    draft.body = move(body);
    return move(draft);
}

// The implementations that classes promise stand apart from their structs,
// so every other file keeps the lint against unsafe code.
export function printThreads(tree: Tree, path: string, scopes: ImportNames): RustFile | null {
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
    const output = out.parts.render("crate::tsonic_threads::", "#![warn(dead_code)]\n", null, scopes);
    return new RustFile(path, output.text, createList<RustVariant>(), createList<string>(), move(authored));
}

// Only the crate root has native adapters. Keep those private, while
// preserving the visibility of a routine with an acknowledged operation.
function boundary(out: mut<Writer>, tree: Tree, native: boolean, routines: Routines, index: uint32): void {
    const row = tree.items.row(index);
    if (!is<Routine>(row)) {
        throw new Error("Missing Rust boundary routine");
    }
    out.text(native ? "mod ts0_native_" : "mod ts0_index_");
    out.text(row.item.worker);
    out.text(" {");
    out.depth += 1;
    out.line();
    routines.write(out, tree, index, row);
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
    if (item.generic) {
        out.text("pub use ");
        out.text(item.path);
        out.text(" as ");
        out.text(item.name);
        return out.text(";");
    }
    out.text("pub type ");
    out.text(item.name);
    const count = item.applicationLifetimes;
    if (count !== null) {
        const prefix = lifetimePrefix(count, null);
        out.text(typeParameters(tree, null, prefix, true));
        out.text(" = ");
        out.path(item.path);
        argumentsOf(out, tree, item.args, prefix);
        return out.text(";");
    }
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
    out.text("pub fn ");
    out.text(name);
    out.text(is<ValueGate>(gate.mode) ? "(" : concat(generics(row.output), "("));
    for (let i: uint32 = 0; i < item.inputs.count; i += 1) {
        if (i !== 0) {
            out.text(", ");
        }
        out.text("a");
        out.text(decimal(i));
        out.text(": ");
        inputType(out, tree, tree.types.at(tree.types.item(item.inputs, i)));
    }
    out.text(") -> ");
    if (fails) {
        out.text("Result<");
    }
    if (gate.waits) {
        out.path("tsonic_runtime::task::Task");
        out.text("<");
    } else if (is<BoundGate>(gate.mode)) {
        out.path("tsonic_runtime::Borrowed");
        out.text("<'a, ");
    }
    printType(out, tree, row.output);
    if (gate.waits || is<BoundGate>(gate.mode)) {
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
    if (is<BoundGate>(gate.mode)) {
        out.path("tsonic_runtime::Borrowed::bind");
        out.text("(");
    }
    ownedResult(out, gate.release, concat(executor, ".clone()"));
    if (is<BoundGate>(gate.mode)) {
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
    if (!row.local) {
        declarationSite(out, row.name);
    }
    out.text(row.constant ? "pub(crate) const " : "pub(crate) static ");
    out.text(row.name);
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
                    out.text("pub type ");
                    out.text(name);
                    out.text(" = ");
                    printType(out, tree, representation);
                } else {
                    out.text("pub use ");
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
        if (nonAscii(tree.fields.row(i).name)) {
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
    out.text("#![allow(dead_code)]");
    out.line();
    if (tree.preserveSpelling) {
        out.text("#![allow(non_snake_case, non_camel_case_types, non_upper_case_globals)]");
        out.line();
    }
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
