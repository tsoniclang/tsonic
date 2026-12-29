import { is, type mut, type uint32 } from "@platform/core";
import type { Cleanup, Descent, Enumeration } from "../tree/item.js";
import { Attempt } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import { sequence } from "./statement.js";
import type { Writer } from "./writer.js";

export function endCall(fails: boolean, executor: boolean): string {
    if (fails) {
        return executor
            ? "tsonic_runtime::TryReleaseWith::try_release_with("
            : "tsonic_runtime::TryRelease::try_release(";
    }
    return executor ? "tsonic_runtime::ReleaseWith::release_with(" : "tsonic_runtime::Release::release(";
}

export function endTail(executor: boolean): string {
    return executor ? ", ts0_executor)" : ")";
}

export function releaseHeader(
    out: mut<Writer>,
    name: string,
    fails: boolean,
    executor: string | null,
    changes: boolean,
): void {
    out.line();
    out.text(fails ? "impl tsonic_runtime::TryRelease" : "impl tsonic_runtime::Release");
    if (executor !== null) {
        out.text("With<");
        out.text(executor);
        out.text(">");
    }
    out.text(" for ");
    out.text(name);
    out.text(fails ? " { fn try_release" : " { fn release");
    if (executor !== null) {
        out.text("_with");
    }
    out.text(changes ? "(mut self" : "(self");
    if (executor !== null) {
        out.text(", ts0_executor: &");
        out.text(executor);
    }
    out.text(fails ? ") -> Result<(), tsonic_runtime::Failure> {" : ") {");
}

export function header(out: mut<Writer>, name: string, fails: boolean, executor: string | null): void {
    releaseHeader(out, name, fails, executor, false);
    out.text(
        executor === null
            ? " tsonic_runtime::release_steps(self)"
            : " tsonic_runtime::release_steps_with(self, ts0_executor)",
    );
    if (!fails) {
        out.text('.expect("infallible release")');
    }
    out.text(" } }");
    out.line();
    out.text("unsafe impl tsonic_runtime::Step");
    if (executor !== null) {
        out.text("<&");
        out.text(executor);
        out.text(">");
    }
    out.text(" for ");
    out.text(name);
    out.text(" { unsafe fn step(at: *mut Self, steps: &mut tsonic_runtime::Steps");
    if (executor !== null) {
        out.text("<&");
        out.text(executor);
        out.text(">");
    }
    out.text(") -> Result<(), tsonic_runtime::Failure> {");
    out.depth += 1;
    out.line();
}

export function structureStep(out: mut<Writer>, tree: Tree, name: string, cleanup: Cleanup): void {
    header(out, name, cleanup.fails, cleanup.executor);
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
    header(out, row.name, row.fails, row.executor);
    out.text("match unsafe { &*at } {");
    out.depth += 1;
    for (let i: uint32 = 0; i < row.arms.count; i += 1) {
        const arm = tree.variants.at(tree.variants.item(row.arms, i));
        out.line();
        out.text("Self::");
        out.text(arm.name);
        out.text("(item) => unsafe { steps.");
        out.text(arm.recursive ? "visit" : arm.fails ? "attempt" : arm.release ? "release" : "native");
        if (!arm.recursive && arm.executor) {
            out.text("_with");
        }
        out.text("(tsonic_runtime::place::project(at, item).cast_mut()) },");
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
