import { Error, is, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, rowAt } from "@platform/list";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import { TextIndex } from "@base/text/text-index";
import { concat, decimal } from "../../platform/format.js";
import type { Block } from "../../tree/block.js";
import type { Type } from "../../tree/type.js";
import type { Tree } from "../../tree/tree.js";
import { Routine } from "../../tree/routine.js";
import { attributes, comments, exportName } from "../attributes.js";
import { binding, lifetimePrefix, lifetimeName } from "../names.js";
import { argumentsOf, generics, parameter, inputType, printType, typeParameters } from "../types.js";
import { block, routineBlock, sequence } from "../statement.js";
import type { Writer } from "../writer.js";

export class Routines {
    private following: Uint32Vector;
    private joined: Uint32Vector;

    constructor(tree: Tree) {
        this.following = zeros(tree.items.count());
        this.joined = zeros(tree.items.count());
        let last = zeros(tree.items.count());
        let groups = new TextIndex(0xffff_fff0);
        for (let i: uint32 = 0; i < tree.items.count(); i += 1) {
            const row = tree.items.row(i);
            if (!is<Routine>(row) || row.effects.acknowledged) {
                continue;
            }
            const owner = row.item.owner;
            if (owner === null) {
                continue;
            }
            const application = row.application;
            const form = concat(ownerLifetimes(tree, row, true), concat(owner, ownerLifetimes(tree, row, false)));
            const signature = application === null ? form : concat(form, concat("#", decimal(application)));
            const group = groups.intern(signature);
            if (group === null) {
                throw new Error("Rust implementation group limit");
            }
            const previous = last.at(group);
            if (previous !== 0) {
                this.following.replace(previous - 1, i + 1);
                this.joined.replace(i, 1);
            }
            last.replace(group, i + 1);
        }
    }

    member(index: uint32): boolean {
        return this.joined.at(index) !== 0;
    }

    write(out: mut<Writer>, tree: Tree, index: uint32, row: Routine): void {
        const owner = row.item.owner;
        if (owner !== null) {
            out.text("impl");
            out.text(ownerLifetimes(tree, row, true));
            out.text(" ");
            out.path(concat("crate::", owner));
            const actuals = row.ownerActuals;
            if (actuals === null) {
                out.text(ownerLifetimes(tree, row, false));
            } else {
                argumentsOf(out, tree, actuals, ownerPrefix(tree, row, false));
            }
            out.text(" {");
            out.depth += 1;
            out.line();
        }
        const symbol = routine(out, tree, row);
        if (this.following.at(index) === 0) {
            endImplementation(out, row);
            adapters(out, tree, row, symbol);
            return;
        }
        let symbols = createList<string | null>();
        for (let next = this.following.at(index); next !== 0; next = this.following.at(next - 1)) {
            const method = tree.items.row(next - 1);
            if (!is<Routine>(method)) {
                throw new Error("Missing Rust method");
            }
            out.newline();
            out.line();
            appendRow(symbols, routine(out, tree, method));
        }
        endImplementation(out, row);
        adapters(out, tree, row, symbol);
        let at: uint32 = 0;
        for (let next = this.following.at(index); next !== 0; next = this.following.at(next - 1)) {
            const method = tree.items.row(next - 1);
            if (!is<Routine>(method)) {
                throw new Error("Missing Rust method");
            }
            adapters(out, tree, method, rowAt(symbols, at));
            at += 1;
        }
    }
}

function adapters(out: mut<Writer>, tree: Tree, row: Routine, symbol: string | null): void {
    if (row.effects.yields) {
        producerBody(out, tree, row);
    }
    if (symbol !== null) {
        fixedExport(out, tree, row, symbol);
    }
}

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
    return typeParameters(tree, row.ownerParameters, ownerPrefix(tree, row, declares), declares);
}

function ownerPrefix(tree: Tree, row: Routine, declares: boolean): string {
    const names = row.ownerNames;
    if (names === null) {
        return declares ? "" : lifetimePrefix(row.ownerLifetimes, "'_");
    }
    let result = "";
    const count = declares ? row.result.declared : row.ownerLifetimes;
    for (let i: uint32 = 0; i < count; i += 1) {
        const name = declares ? i + 1 : tree.lifetimes.at(names + i);
        if (!declares || ownerNames(tree, row, name)) {
            result = concat(result, concat(result === "" ? "<" : ", ", lifetimeName(name)));
        }
    }
    return result;
}

// The function declares what its implementation does not declare.
function routineLifetimes(tree: Tree, row: Routine): string {
    let result = row.scoped ? "<'scope" : row.outlives ? "<'scope, 'env: 'scope" : "";
    for (let name: uint32 = 1; row.result.bound && name <= row.result.declared; name += 1) {
        if (!ownerNames(tree, row, name)) {
            result = concat(result, concat(result === "" ? "<" : ", ", lifetimeName(name)));
        }
    }
    return typeParameters(tree, row.parameters, result, true);
}

function routineBounds(out: mut<Writer>, tree: Tree, row: Routine): void {
    const predicates = row.predicates;
    if (predicates === null) {
        return;
    }
    out.line();
    out.text("where");
    out.depth += 1;
    for (let i: uint32 = 0; i < predicates.count; i += 1) {
        out.line();
        const subject = tree.types.at(tree.types.item(predicates, i));
        const bounds = subject.bounds;
        if (bounds === null) {
            throw new Error("Missing Rust predicate trait");
        }
        if (subject.declared !== 0) {
            out.text("for<");
            for (let j: uint32 = 0; j < subject.declared; j += 1) {
                if (j !== 0) {
                    out.text(", ");
                }
                out.text(lifetimeName(row.result.declared + j + 1));
            }
            out.text("> ");
        }
        printType(out, tree, subject);
        for (let j: uint32 = 0; j < bounds.count; j += 1) {
            out.text(j === 0 ? ": " : " + ");
            printType(out, tree, tree.types.at(tree.types.item(bounds, j)));
        }
        out.text(",");
    }
    out.depth -= 1;
    out.line();
}

function routine(out: mut<Writer>, tree: Tree, row: Routine): string | null {
    const owner = row.item.owner;
    if (owner === null) {
        out.bind(row.item.name);
    }
    comments(out, tree, row.leading);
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
    const group = row.inputs.count === 0 ? null : out.parts.begin(out.depth, "");
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        if (i !== 0) {
            out.parts.separator();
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
            inputType(out, tree, input.type);
        } else {
            parameter(out, tree, input);
        }
    }
    const task = row.effects.waits && !row.effects.yields;
    const prefix = row.prefix;
    const unit =
        row.result.name === "()" && !row.effects.fails && !row.effects.waits && !row.effects.yields && prefix === null;
    if (group !== null) {
        out.parts.end(group, "", ",");
    }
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
    routineBounds(out, tree, row);
    if (row.effects.yields) {
        producer(out, tree, row);
    } else {
        if (row.predicates === null) {
            out.text(" ");
        }
        out.ownsExecutor = row.hasExecutor && row.effects.waits;
        if (row.ready) {
            readyTask(out, tree, row);
        } else if (prefix === null) {
            routineBlock(out, tree, row.body, unit);
        } else {
            splitTask(out, tree, row, prefix);
        }
        out.ownsExecutor = false;
    }
    if (row.hasExecutor) {
        out.endExecutor();
    }
    if (row.trailing !== null) {
        out.line();
        comments(out, tree, row.trailing);
    }
    out.callerName = "executor";
    return symbol;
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
        inputType(out, tree, tree.parameters.at(tree.parameters.item(row.inputs, i)).type);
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
}

function producerBody(out: mut<Writer>, tree: Tree, row: Routine): void {
    if (row.hasExecutor) {
        out.callerName = binding(tree, tree.parameters.at(tree.parameters.item(row.inputs, row.inputs.count - 1)).name);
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
    if (row.hasExecutor) {
        out.endExecutor();
        out.callerName = "executor";
    }
}
