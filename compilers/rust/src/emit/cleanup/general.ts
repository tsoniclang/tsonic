import {
    Address,
    Builtin,
    Element,
    type Expression,
    Extract,
    Load,
    Field as Member,
    Part,
    Payload,
    Variable,
} from "../../tree/expression.js";
import { IdList } from "@base/identity/list";
import { AsyncSequence, ConstructorBody, SequenceBody, Task } from "@program/targets/control/bodies";
import { type Departure, EntryKey, Finish, Raise } from "@program/targets/control/events";
import {
    Action,
    Arrive,
    EndValue,
    Guarded,
    Install,
    type InstallValue,
    StepRef,
    type Work,
} from "@program/targets/control/cleanup";
import { Branch, End as EndCall, ReportEnd, SaveEnd } from "../../tree/statement.js";
import { type CleanupInput, Prepared, entryBlock, sampled } from "./entries.js";
import type { Block } from "../../tree/block.js";
import type { Source } from "../frame/source.js";
import { Error, type borrow, is, type mut } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { depart, finishInterval, proceed } from "../statements/exits.js";
import { install } from "../statements/stores.js";
import { applyChanges, endHeld, endsInParts, writeEnd } from "./ends.js";
import { BindingRef } from "@core/bodies/structure";
import { markReceiver } from "../expressions/construction.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Tree } from "../../tree/tree.js";

export function writeStep(
    frame: mut<Frame>,
    page: Source,
    at: StepRef,
    input: CleanupInput,
    stop: StepRef | null,
): void {
    if (stop !== null && stop.position === at.position && stop.plan.position === at.plan.position) {
        return;
    }
    const graph = rowAt(page.cleanup.generals, at.plan.position);
    const step = rowAt(graph.steps, at.position);
    if (is<Guarded>(step)) {
        const join = step.join;
        const boundary = join === null ? stop : join;
        const test = sampled(frame, step.sample);
        const chosen = step.yes;
        const other = step.no;
        frame.begin();
        if (chosen !== null) {
            writeStep(frame, page, chosen, input, boundary);
        }
        const yes = frame.end();
        frame.begin();
        if (other !== null) {
            writeStep(frame, page, other, input, boundary);
        }
        const no = frame.end();
        const form = page.body.form;
        if (
            !frame.assembled &&
            is<ConstructorBody>(form) &&
            ((no.count === 0 && endsPart(page, form.receiver, chosen, boundary)) ||
                (yes.count === 0 && endsPart(page, form.receiver, other, boundary)))
        ) {
            markReceiver(frame, page, form.receiver);
        }
        frame.statement(new Branch(test, yes, no));
        if (join !== null) {
            writeStep(frame, page, join, input, stop);
        }
        return;
    }
    applyChanges(frame, step.before);
    const work: borrow<Work> = step.work;
    if (is<Install>(work)) {
        const owner = rowAt(page.cleanup.entries, work.entry.position);
        const value: borrow<InstallValue | null> = owner.install;
        if (owner.key.owner.serial !== work.entry.owner.serial || value === null) {
            throw new Error("Missing selected replacement");
        }
        install(frame, page, value, is<Prepared>(input) ? input : null);
    } else {
        const failed: borrow<Departure | null> = step.failure;
        const after = step.success;
        const inside =
            after === null ||
            stop === null ||
            stop.position !== after.position ||
            stop.plan.position !== after.plan.position;
        if (inside && failed !== null && commonInstall(frame, page, step, input, stop)) {
            return;
        }
        let rest = input;
        let old: ExpressionId | null = null;
        if (is<EndValue>(work) && is<Prepared>(input) && displaced(frame, work, input) && installs(page, after, stop)) {
            old = exchange(frame, input);
            let done = input;
            done.installed = true;
            rest = done;
        }
        let residual: Block | null = null;
        if (failed !== null) {
            frame.begin();
            depart(frame, page, failed, null, rest);
            residual = frame.end();
        }
        if (old !== null && is<EndValue>(work)) {
            endHeld(frame, page, work, residual, old);
        } else {
            writeEnd(frame, page, work, residual, rest);
        }
        if (after !== null) {
            writeStep(frame, page, after, rest, stop);
        }
        return;
    }
    const next = step.success;
    if (next !== null) {
        writeStep(frame, page, next, input, stop);
    }
}

// Rust cannot move out of a place that a reference reaches. The end of
// the whole old value there takes what an exchange with the new value gives.
function displaced(frame: Frame, end: EndValue, input: Prepared): boolean {
    return !input.installed && rowCount(end.value.path) === input.depth && reached(frame.tree, input.place);
}

function reached(tree: Tree, place: ExpressionId): boolean {
    const row = tree.expressionAt(place);
    if (is<Member>(row)) {
        return tree.isReference(row.object) || reached(tree, row.object);
    }
    if (is<Variable>(row)) {
        // A captured name is a field of the environment that the call lends.
        return tree.bindings.at(row.name).capture !== null;
    }
    return is<Element | Part | Load | Payload | Extract>(row);
}

// Whether this side of a choice ends a separate field of the receiver.
function endsPart(page: Source, receiver: BindingRef, from: StepRef | null, stop: StepRef | null): boolean {
    let next = from;
    while (next !== null) {
        if (stop !== null && stop.position === next.position && stop.plan.position === next.plan.position) {
            return false;
        }
        const step = rowAt(rowAt(page.cleanup.generals, next.plan.position).steps, next.position);
        if (is<Guarded>(step)) {
            return false;
        }
        const work: borrow<Work> = step.work;
        if (is<EndValue>(work)) {
            const root = work.value.root;
            if (is<BindingRef>(root) && root.position === receiver.position && rowCount(work.value.path) !== 0) {
                return true;
            }
        }
        next = step.success;
    }
    return false;
}

// Whether the installation follows before the join of the enclosing choice.
function installs(page: Source, from: StepRef | null, stop: StepRef | null): boolean {
    let next = from;
    while (next !== null) {
        if (stop !== null && stop.position === next.position && stop.plan.position === next.plan.position) {
            return false;
        }
        const step = rowAt(rowAt(page.cleanup.generals, next.plan.position).steps, next.position);
        if (is<Guarded>(step)) {
            return false;
        }
        if (is<Install>(step.work)) {
            return true;
        }
        next = step.success;
    }
    return false;
}

// The selected end has an Install successor on both paths. Only the
// installation itself is common. Preserve the rest of each continuation.
function commonInstall(
    frame: mut<Frame>,
    page: Source,
    step: Action,
    input: CleanupInput,
    stop: StepRef | null,
): boolean {
    const next = step.success;
    const failed: borrow<Departure | null> = step.failure;
    const removed: borrow<Work> = step.work;
    if (is<EndValue>(removed) && endsInParts(frame, page, removed)) {
        return false;
    }
    if (next === null || failed === null || !is<Raise>(failed.pending.reason)) {
        return false;
    }
    const effective = page.cleanup.first(failed.entry);
    if (is<Arrive>(effective)) {
        return false;
    }
    const entry = rowAt(page.cleanup.entries, effective.position);
    const start = entry.start;
    if (!is<StepRef>(start) || rowCount(entry.sample) !== 0 || rowCount(entry.changes) !== 0) {
        return false;
    }
    const left = rowAt(rowAt(page.cleanup.generals, next.plan.position).steps, next.position);
    const right = rowAt(rowAt(page.cleanup.generals, start.plan.position).steps, start.position);
    if (
        is<Guarded>(left) ||
        is<Guarded>(right) ||
        rowCount(left.before) !== 0 ||
        rowCount(right.before) !== 0 ||
        left.failure !== null ||
        right.failure !== null ||
        right.success !== null
    ) {
        return false;
    }
    const a: borrow<Work> = left.work;
    const b: borrow<Work> = right.work;
    const end: borrow<Work> = step.work;
    if (
        !is<Install>(a) ||
        !is<Install>(b) ||
        is<Install>(end) ||
        a.entry.position !== b.entry.position ||
        a.entry.owner.serial !== b.entry.owner.serial
    ) {
        return false;
    }
    const owner = rowAt(page.cleanup.entries, a.entry.position);
    const value: borrow<InstallValue | null> = owner.install;
    if (value === null) {
        throw new Error("Missing common installation");
    }
    const saved = frame.fresh();
    if (is<Prepared>(input) && is<EndValue>(end) && displaced(frame, end, input)) {
        const old = exchange(frame, input);
        const executor = page.layout.releaseExecutor(end.type) !== null;
        frame.statement(new EndCall(old, new SaveEnd(saved), executor));
        proceed(frame, page, value.at);
    } else {
        writeEnd(frame, page, end, new SaveEnd(saved), input);
        install(frame, page, value, is<Prepared>(input) ? input : null);
    }
    const following = entry.success;
    const direct =
        is<Finish>(failed.arrival) &&
        rowCount(failed.continuation) === 0 &&
        !is<Task | AsyncSequence | SequenceBody>(page.body.form) &&
        is<Arrive>(following);
    let residual: Block | null = null;
    if (!direct) {
        frame.begin();
        if (is<EntryKey>(following)) {
            entryBlock(frame, page, following, input);
        }
        finishInterval(frame, page, failed, null);
        residual = frame.end();
    }
    frame.statement(new ReportEnd(saved, residual));
    const success = left.success;
    if (success !== null) {
        writeStep(frame, page, success, input, stop);
    }
    return true;
}

function exchange(frame: mut<Frame>, input: Prepared): ExpressionId {
    let args = new IdList<Expression>();
    args.append(frame.expression(new Address(input.place, true, true)));
    args.append(input.value);
    const inputs = frame.tree.expressions.run(args);
    return frame.expression(new Builtin("std::mem::replace", inputs, false));
}
