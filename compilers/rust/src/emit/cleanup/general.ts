import { Task, AsyncSequence, SequenceBody } from "@program/targets/control/bodies";
import { Raise, Finish, EntryKey } from "@program/targets/control/events";
import { type Action, NoWork, Arrive } from "@program/targets/control/cleanup";
import { SaveEnd, ReportEnd } from "../../tree/statement.js";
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
import { finishInterval, depart } from "../statements/exits.js";
import { install } from "../statements/stores.js";
import type { InstallValue } from "@program/targets/control/cleanup";
import { Error } from "@platform/core";
import { sampled } from "./entries.js";
import { writeEnd, applyChanges } from "./ends.js";

import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import { type GeneralRef, StepRef } from "@program/targets/control/cleanup";

export function writeGeneral(frame: mut<Frame>, page: Source, plan: GeneralRef): void {
    const planBody = rowAt(page.cleanup.generals, plan.position);
    if (rowCount(planBody.steps) !== 0) {
        writeStep(frame, page, new StepRef(plan, 0), null);
    }
}

export function writeStep(frame: mut<Frame>, page: Source, at: StepRef, input: CleanupInput): void {
    const graph = rowAt(page.cleanup.generals, at.plan.position);
    const step = rowAt(graph.steps, at.position);
    if (is<Guarded>(step)) {
        const test = sampled(frame, step.sample);
        const chosen = step.yes;
        const other = step.no;
        frame.begin();
        if (chosen !== null) {
            writeStep(frame, page, chosen, input);
        }
        const yes = frame.end();
        frame.begin();
        if (other !== null) {
            writeStep(frame, page, other, input);
        }
        const no = frame.end();
        frame.statement(new Branch(test, yes, no));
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
        if (failed !== null && commonInstall(frame, page, step, failed, input)) {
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
        writeStep(frame, page, next, input);
    }
}

// The selected end has an Install successor on both paths. Only the
// installation itself is common. Preserve the rest of each continuation.
function commonInstall(frame: mut<Frame>, page: Source, step: Action, failed: Departure, input: CleanupInput): boolean {
    const next = step.success;
    if (next === null || !is<Raise>(failed.pending.reason) || rowCount(failed.changes) !== 0) {
        return false;
    }
    const entry = rowAt(page.cleanup.entries, failed.entry.position);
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
    writeEnd(frame, page, end, new SaveEnd(saved), input);
    install(frame, page, value, is<Prepared>(input) ? input : null);
    const following = entry.success;
    let direct = is<Finish>(failed.arrival) && !is<Task | AsyncSequence | SequenceBody>(page.body.form);
    if (is<EntryKey>(following)) {
        const tail = rowAt(page.cleanup.entries, following.position);
        direct =
            direct &&
            is<NoWork>(tail.start) &&
            is<Arrive>(tail.success) &&
            rowCount(tail.sample) === 0 &&
            rowCount(tail.changes) === 0 &&
            tail.install === null;
    }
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
        writeStep(frame, page, success, input);
    }
    return true;
}
