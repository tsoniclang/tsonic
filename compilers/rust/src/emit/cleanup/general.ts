import { Address, Builtin, Element, Load, Part, type Expression } from "../../tree/expression.js";
import { IdList } from "@base/identity/list";
import { Task, AsyncSequence, SequenceBody } from "@program/targets/control/bodies";
import { Raise, Finish, EntryKey } from "@program/targets/control/events";
import { Action, Arrive, EndValue } from "@program/targets/control/cleanup";
import { SaveEnd, ReportEnd, End as EndCall, Destroy } from "../../tree/statement.js";
import { entryBlock, Prepared } from "./entries.js";
import type { Block } from "../../tree/block.js";
import type { CleanupInput } from "./entries.js";
import type { Source } from "../frame/source.js";
import type { borrow } from "@platform/core";
import type { Work } from "@program/targets/control/cleanup";
import type { Departure } from "@program/targets/control/events";
import { is, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Guarded, Install } from "@program/targets/control/cleanup";
import { Branch } from "../../tree/statement.js";
import { finishInterval, depart, proceed } from "../statements/exits.js";
import { install } from "../statements/stores.js";
import type { InstallValue } from "@program/targets/control/cleanup";
import { Error } from "@platform/core";
import { sampled } from "./entries.js";
import { writeEnd, applyChanges } from "./ends.js";

import type { mut } from "@platform/core";
import type { Frame, ExpressionId } from "../frame/frame.js";
import { type GeneralRef, StepRef } from "@program/targets/control/cleanup";

export function writeGeneral(frame: mut<Frame>, page: Source, plan: GeneralRef): void {
    const planBody = rowAt(page.cleanup.generals, plan.position);
    if (rowCount(planBody.steps) !== 0) {
        writeStep(frame, page, new StepRef(plan, 0), null, null);
    }
}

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
        if (
            inside &&
            failed === null &&
            after !== null &&
            is<EndValue>(work) &&
            is<Prepared>(input) &&
            input.slot === null &&
            is<Element | Part | Load>(frame.tree.expressions.at(input.place))
        ) {
            const following = rowAt(rowAt(page.cleanup.generals, after.plan.position).steps, after.position);
            if (is<Action>(following) && following.failure === null && rowCount(following.before) === 0) {
                const action: borrow<Work> = following.work;
                if (is<Install>(action)) {
                    const selected = rowAt(page.cleanup.entries, action.entry.position);
                    const value: borrow<InstallValue | null> = selected.install;
                    if (value === null || selected.key.owner.serial !== action.entry.owner.serial) {
                        throw new Error("Missing replacement installation");
                    }
                    const old = exchange(frame, input);
                    const executor = page.layout.releaseExecutor(work.type) !== null;
                    if (page.layout.releasing.throws(work.type)) {
                        frame.statement(new EndCall(old, null, executor));
                    } else {
                        const native = page.layout.drops(page.program, work.type) || !page.layout.ends(work.type);
                        frame.statement(new Destroy(old, native, executor));
                    }
                    proceed(frame, page, value.at);
                    const rest = following.success;
                    if (rest !== null) {
                        writeStep(frame, page, rest, input, stop);
                    }
                    return;
                }
            }
        }
        if (inside && failed !== null && commonInstall(frame, page, step, input, stop)) {
            return;
        }
        let residual: Block | null = null;
        if (failed !== null) {
            frame.begin();
            depart(frame, page, failed, null, input);
            residual = frame.end();
        }
        writeEnd(frame, page, work, residual, input);
    }
    const next = step.success;
    if (next !== null) {
        writeStep(frame, page, next, input, stop);
    }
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
    if (
        is<Prepared>(input) &&
        is<EndValue>(end) &&
        input.slot === null &&
        is<Element | Part | Load>(frame.tree.expressions.at(input.place))
    ) {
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
