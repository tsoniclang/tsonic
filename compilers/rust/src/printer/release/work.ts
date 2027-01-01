import { is } from "@platform/core";
import { NativeWork, VisitWork, OptionalWork, UnboxWork, RangeWork } from "../../tree/work.js";
import { type mut, type uint32 } from "@platform/core";
import { concat, decimal } from "../../platform/format.js";
import type { Tree } from "../../tree/tree.js";
import type { Queue, Work } from "../../tree/work.js";
import type { Writer } from "../writer.js";
import { renderType } from "../types.js";
import { endCall, tied } from "./header.js";

export function queues(out: mut<Writer>, tree: Tree): void {
    for (let i: uint32 = 0; i < tree.queues.groups.count(); i += 1) {
        queue(out, tree, tree.queues.groups.row(i));
    }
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
        if (is<RangeWork>(row.action)) {
            out.text("<");
        }
        renderType(out, tree, row.type, loans);
        if (is<RangeWork>(row.action)) {
            out.text(" as IntoIterator>::IntoIter");
        }
        out.text("),");
    }
    out.depth -= 1;
    out.line();
    out.text("}");
    out.line();
    out.text("impl ");
    out.path("tsonic_runtime::Work");
    if (executor !== null) {
        out.text("<&");
        out.text(executor);
        out.text(">");
    }
    out.text(" for ");
    out.text(loans ? concat(group.name, "<'_>") : group.name);
    out.text(" { fn resume(self, ");
    out.beginSteps("Self", executor);
    out.text(" match self {");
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
    out.endSteps();
    out.line();
}

export function enqueue(out: mut<Writer>, tree: Tree, index: uint32, value: string): void {
    const item = tree.queues.work.row(index);
    out.steps();
    out.text(".push(");
    out.path(concat("crate::tsonic_types::", item.queue.name));
    out.text("::Job");
    out.text(decimal(index));
    out.text("(");
    out.text(value);
    if (is<RangeWork>(item.action)) {
        out.text(".into_iter()");
    }
    out.text("))");
}

function resume(out: mut<Writer>, tree: Tree, row: Work, index: uint32): void {
    const method = row.action;
    out.line();
    out.text("Self::Job");
    out.text(decimal(index));
    out.text(is<RangeWork>(method) ? "(mut items) => { " : "(value) => { ");
    if (is<RangeWork | OptionalWork | UnboxWork>(method)) {
        const child = is<RangeWork>(method) ? method.child : is<OptionalWork>(method) ? method.child : method.child;
        if (is<RangeWork>(method)) {
            out.text("if let Some(value) = items.next_back() { ");
            out.steps();
            out.text(".push(Self::Job");
            out.text(decimal(index));
            out.text("(items)); ");
        } else if (is<OptionalWork>(method)) {
            out.text("if let Some(value) = value { ");
        }
        enqueue(out, tree, child, is<UnboxWork>(method) ? "value.into_inner()" : "value");
        out.text(is<UnboxWork>(method) ? "; Ok(())" : "; } Ok(())");
    } else if (is<VisitWork>(method)) {
        out.path("tsonic_runtime::Step::step");
        out.text("(value, ");
        out.steps();
        out.text(")");
    } else if (is<NativeWork>(method)) {
        out.text("let _released = value; Ok(())");
    } else {
        const fails = method.fails;
        const executor = method.executor;
        endCall(out, fails, executor);
        out.text("value");
        if (executor) {
            out.text(", ");
            out.steps();
            out.text(".executor()");
        }
        out.text(")");
        if (!fails) {
            out.text("; Ok(())");
        }
    }
    out.text(" },");
}
