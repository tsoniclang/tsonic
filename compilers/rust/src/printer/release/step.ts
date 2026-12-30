import { enqueue, tied } from "./work.js";
import { header, releaseHeader, StepOwner } from "./header.js";
import { groupName } from "../../tree/work.js";
import { Error, is, type mut, type uint32 } from "@platform/core";
import type { Cleanup, Descent, Enumeration } from "../../tree/item.js";
import { Attempt } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { sequence } from "../statement.js";
import type { Writer } from "../writer.js";

function stepOwner(tree: Tree, name: string, lifetime: boolean, group: uint32 | null): StepOwner {
    return new StepOwner(name, lifetime, group !== null && tied(tree, groupName(group)));
}

export function structureStep(out: mut<Writer>, tree: Tree, name: string, lifetime: boolean, cleanup: Cleanup): void {
    header(out, stepOwner(tree, name, lifetime, cleanup.group), cleanup.fails, cleanup.executor, cleanup.group);
    if (cleanup.executor !== null && cleanup.changes) {
        out.text("let ts0_executor = steps.executor(); ");
    }
    cleanupBody(out, tree, cleanup);
    out.depth -= 1;
    out.line();
    out.text("} }");
}

function recordsFailure(tree: Tree, cleanup: Cleanup): boolean {
    for (let i: uint32 = 0; i < cleanup.actions.count; i += 1) {
        if (is<Attempt>(tree.statement(cleanup.actions, i))) {
            return true;
        }
    }
    return false;
}

export function cleanupBody(out: mut<Writer>, tree: Tree, cleanup: Cleanup): void {
    const records = recordsFailure(tree, cleanup);
    if (records) {
        out.text("let mut cleanup = Ok(());");
        out.line();
    }
    sequence(out, tree, cleanup.actions);
    if (records) {
        out.text("cleanup");
    } else if (cleanup.fails || cleanup.recursive) {
        out.text("Ok(())");
    }
}

export function enumStep(out: mut<Writer>, tree: Tree, row: Enumeration): void {
    header(out, stepOwner(tree, row.name, row.lifetime, row.group), row.fails, row.executor, row.group);
    out.text("match self {");
    out.depth += 1;
    for (let i: uint32 = 0; i < row.arms.count; i += 1) {
        const arm = tree.variants.at(tree.variants.item(row.arms, i));
        out.line();
        out.text("Self::");
        out.text(arm.name);
        out.text("(item) => ");
        const job = arm.job;
        if (job === null) {
            throw new Error("Missing checked recursive alternative");
        }
        enqueue(out, tree, job, "item");
        out.text(",");
    }
    out.depth -= 1;
    out.line();
    out.text("} Ok(())");
    out.depth -= 1;
    out.line();
    out.text("} }");
}

// The current owner stays complete through its hook. Child iterators
// own all unvisited siblings and release their backing on exhaustion.
export function descent(out: mut<Writer>, tree: Tree, name: string, row: Descent): void {
    releaseHeader(out, name, row.fails, row.executor, true);
    out.depth += 1;
    out.line();
    if (row.fails) {
        out.text("let mut cleanup = Ok(());");
        out.line();
    }
    if (row.children) {
        out.text("let mut pending = Vec::new();");
        out.line();
    }
    out.text(row.children ? "'owners: loop {" : "loop {");
    out.depth += 1;
    out.line();
    sequence(out, tree, row.actions);
    out.text(row.children ? "pending.push(self." : "self = match self.");
    out.text(row.field);
    if (row.children) {
        child(out);
    } else {
        out.text(" { Some(next) => next.into_inner(), None => break };");
    }
    out.depth -= 1;
    out.line();
    out.text("}");
    if (row.fails) {
        out.line();
        out.text("cleanup");
    }
    out.depth -= 1;
    out.line();
    out.text("} }");
}

function child(out: mut<Writer>): void {
    out.text(".into_iter());");
    out.line();
    out.text("loop {");
    out.depth += 1;
    out.line();
    out.text("let Some(items) = pending.last_mut() else { break 'owners };");
    out.line();
    out.text("if let Some(next) = items.next_back() { self = next; break; }");
    out.line();
    out.text("let _ = pending.pop();");
    out.depth -= 1;
    out.line();
    out.text("}");
}
