import { type mut, type uint32 } from "@platform/core";
import { concat, decimal } from "../../platform/format.js";
import type { Tree } from "../../tree/tree.js";
import type { Queue, Work } from "../../tree/work.js";
import type { Type } from "../../tree/type.js";
import type { Writer } from "../writer.js";
import { renderType } from "../types.js";
import { endCall } from "./header.js";

export function queues(out: mut<Writer>, tree: Tree): void {
    for (let i: uint32 = 0; i < tree.queues.groups.count(); i += 1) {
        queue(out, tree, tree.queues.groups.row(i));
    }
}

function carriesLifetime(tree: Tree, type: Type): boolean {
    const inner = type.inner;
    const second = type.second;
    return (
        type.lifetime ||
        type.name === "&" ||
        type.name === "&mut" ||
        (inner !== null && carriesLifetime(tree, tree.types.at(inner))) ||
        (second !== null && carriesLifetime(tree, tree.types.at(second)))
    );
}

// Whether a value on the work stack of the group holds a loan.
export function tied(tree: Tree, name: string): boolean {
    for (let i: uint32 = 0; i < tree.queues.work.count(); i += 1) {
        const row = tree.queues.work.row(i);
        if (row.queue.name === name && carriesLifetime(tree, row.type)) {
            return true;
        }
    }
    return false;
}

function queue(out: mut<Writer>, tree: Tree, group: Queue): void {
    const executor = group.executor;
    out.text("pub enum ");
    out.text(group.name);
    const loans = tied(tree, group.name);
    out.text(loans ? "<'a> {" : " {");
    out.depth += 1;
    for (let i: uint32 = 0; i < tree.queues.work.count(); i += 1) {
        const row = tree.queues.work.row(i);
        if (row.queue.name !== group.name) {
            continue;
        }
        out.line();
        out.text("Job");
        out.text(decimal(i));
        out.text("(");
        if (row.action === "range") {
            out.text("<");
        }
        renderType(out, tree, row.type, loans);
        if (row.action === "range") {
            out.text(" as IntoIterator>::IntoIter");
        }
        out.text("),");
    }
    out.depth -= 1;
    out.line();
    out.text("}");
    out.line();
    out.text("impl tsonic_runtime::Work");
    if (executor !== null) {
        out.text("<&");
        out.text(executor);
        out.text(">");
    }
    out.text(" for ");
    out.text(loans ? concat(group.name, "<'_>") : group.name);
    out.text(entersSteps(tree, group.name) ? " { fn resume(self, steps" : " { fn resume(self, _");
    out.text(": &mut tsonic_runtime::Steps<Self");
    if (executor !== null) {
        out.text(", &");
        out.text(executor);
    }
    out.text(">) -> Result<(), tsonic_runtime::Failure> { match self {");
    out.depth += 1;
    for (let i: uint32 = 0; i < tree.queues.work.count(); i += 1) {
        const row = tree.queues.work.row(i);
        if (row.queue.name === group.name) {
            resume(out, tree, row, i);
        }
    }
    out.depth -= 1;
    out.line();
    out.text("} } }");
    out.line();
}

export function enqueue(out: mut<Writer>, tree: Tree, index: uint32, value: string): void {
    const item = tree.queues.work.row(index);
    out.text("steps.push(");
    out.text(item.queue.name);
    out.text("::Job");
    out.text(decimal(index));
    out.text("(");
    out.text(value);
    if (item.action === "range") {
        out.text(".into_iter()");
    }
    out.text("))");
}

// A group whose rows all end natively adds no further step.
function entersSteps(tree: Tree, name: string): boolean {
    for (let i: uint32 = 0; i < tree.queues.work.count(); i += 1) {
        const row = tree.queues.work.row(i);
        const method = row.action;
        if (
            row.queue.name === name &&
            (row.child !== null || method === "visit" || method === "attempt_with" || method === "release_with")
        ) {
            return true;
        }
    }
    return false;
}

function resume(out: mut<Writer>, tree: Tree, row: Work, index: uint32): void {
    const method = row.action;
    out.line();
    out.text("Self::Job");
    out.text(decimal(index));
    out.text(method === "range" ? "(mut items) => { " : "(value) => { ");
    const child = row.child;
    if (child !== null) {
        if (method === "range") {
            out.text("if let Some(value) = items.next_back() { steps.push(Self::Job");
            out.text(decimal(index));
            out.text("(items)); ");
        } else if (method === "some") {
            out.text("if let Some(value) = value { ");
        }
        enqueue(out, tree, child, method === "unbox" ? "value.into_inner()" : "value");
        out.text(method === "unbox" ? "; Ok(())" : "; } Ok(())");
    } else if (method === "visit") {
        out.text("tsonic_runtime::Step::step(value, steps)");
    } else if (method === "native") {
        out.text("let _released = value; Ok(())");
    } else {
        const fails = method === "attempt" || method === "attempt_with";
        const executor = method === "attempt_with" || method === "release_with";
        out.text(endCall(fails, executor));
        out.text(executor ? "value, steps.executor())" : "value)");
        if (!fails) {
            out.text("; Ok(())");
        }
    }
    out.text(" },");
}
