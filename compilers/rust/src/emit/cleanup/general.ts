import { Prepared } from "./entries.js";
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
import { depart } from "../statements/exits.js";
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
