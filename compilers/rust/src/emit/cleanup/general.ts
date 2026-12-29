import { is, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Guarded, Install } from "@program/targets/control/cleanup";
import { Branch } from "../../tree/statement.js";
import { depart } from "../statements/exits.js";
import { entryBlock, sampled } from "./entries.js";
import { writeEnd, applyChanges } from "./ends.js";

import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import { type GeneralRef, StepRef } from "@program/targets/control/cleanup";

export function writeGeneral(frame: mut<Frame>, plan: GeneralRef): void {
    const planBody = rowAt(frame.cleanup.generals, plan.position);
    if (rowCount(planBody.steps) !== 0) writeStep(frame, new StepRef(plan, 0));
}

export function writeStep(frame: mut<Frame>, at: StepRef): void {
    const graph = rowAt(frame.cleanup.generals, at.plan.position);
    const step = rowAt(graph.steps, at.position);
    if (is<Guarded>(step)) {
        const test = sampled(frame, step.sample);
        const chosen = step.yes;
        const other = step.no;
        frame.begin();
        if (chosen !== null) writeStep(frame, chosen);
        const yes = frame.end();
        frame.begin();
        if (other !== null) writeStep(frame, other);
        const no = frame.end();
        frame.statement(new Branch(test, yes, no));
        return;
    }
    applyChanges(frame, step.before);
    const work = step.work;
    if (is<Install>(work)) entryBlock(frame, work.entry);
    else {
        const before = frame.selectedFailure;
        const remember = frame.rememberFailure;
        const failed = step.failure;
        if (failed !== null) {
            frame.begin();
            depart(frame, failed);
            frame.selectedFailure = frame.end();
        } else frame.selectedFailure = null;
        frame.rememberFailure = false;
        writeEnd(frame, work, step.site);
        frame.selectedFailure = before;
        frame.rememberFailure = remember;
    }
    const next = step.success;
    if (next !== null) writeStep(frame, next);
}
