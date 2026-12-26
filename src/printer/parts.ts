import type { Id } from "@base/identity/id";
import type { mut, uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";
import type { Binding } from "../tree/binding.js";
import type { Decompose, Remainder } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { expression } from "./code.js";
import { binding } from "./names.js";
import type { Writer } from "./writer.js";

function assign(out: mut<Writer>, tree: Tree, target: Id<Binding>, rhs: string): void {
    out.line();
    out.text(binding(tree, target));
    const manual = tree.bindings.at(target).manual;
    out.text(manual ? ".write(" : " = ");
    out.text(rhs);
    out.text(manual ? ");" : ";");
}

function gap(out: mut<Writer>, count: uint32, keep: boolean): void {
    if (count === 0) return;
    out.line();
    out.text(keep ? "skipped.extend(items.by_ref().take(" : "items.by_ref().take(");
    out.text(decimal(count));
    out.text(keep ? "));" : ").for_each(drop);");
}

function elements(out: mut<Writer>, tree: Tree, row: Decompose, rest: Remainder): void {
    const count = rest.count;
    const skipped = rest.skipped;
    const tail = rest.tail;
    if (count !== null) assign(out, tree, count, "tsonic_runtime::list::count(source.len())");
    if (skipped !== null) {
        out.line();
        out.text("let mut skipped = Vec::new();");
    }
    out.line();
    if (tail !== null && count !== null) {
        out.text("let mut items = source.drain(..source.len().min(");
        out.text(decimal(row.width));
        out.text("));");
    } else out.text("let mut items = source.into_iter();");
    let from: uint32 = 0;
    for (let i: uint32 = 0; i < row.named.count; i += 1) {
        const target = tree.destinations.at(tree.destinations.item(row.named, i));
        gap(out, target.position - from, skipped !== null);
        const next = row.flatten ? "items.next().flatten()" : "items.next()";
        assign(out, tree, target.target, count === null ? "items.next().unwrap()" : next);
        from = target.position + 1;
    }
    gap(out, row.width - from, skipped !== null);
    out.line();
    if (tail === null && skipped !== null) out.text("skipped.extend(items);");
    else if (tail === null || count !== null) out.text("drop(items);");
    if (skipped !== null) assign(out, tree, skipped, rest.fixed ? "skipped.try_into().ok().unwrap()" : "skipped");
    if (tail !== null) assign(out, tree, tail, count === null ? "items.collect()" : "source");
}

export function decompose(out: mut<Writer>, tree: Tree, row: Decompose): void {
    out.text("{ let mut source = ");
    expression(out, tree, row.owner);
    out.text(";");
    out.depth += 1;
    const rest = row.rest;
    if (rest !== null) elements(out, tree, row, rest);
    else {
        for (let i: uint32 = 0; i < row.named.count; i += 1) {
            const target = tree.destinations.at(tree.destinations.item(row.named, i));
            assign(out, tree, target.target, concat("source.field", decimal(target.position)));
        }
    }
    out.depth -= 1;
    out.line();
    out.text("}");
}
