import { exhaustionWork } from "./iteration.js";
import { Loop, Traversal } from "@core/bodies/statements";
import type { Use, Suspension, ItemDelivery } from "@program/targets/control/events";
import { Id } from "@base/identity/id";
import type { StatementRef } from "@core/bodies/structure";
import { Error, is, type mut } from "@platform/core";
import {
    type Arrival,
    BreakTo,
    Closing,
    ContinueAt,
    type Departure,
    type Pending,
    Raise,
    ReturnResult,
} from "@program/targets/control/events";
import { Label } from "../../tree/binding.js";
import { Break, Continue, Raise as Throw, Return } from "../../tree/statement.js";
import { enterCleanup, quiet } from "../cleanup/entries.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

export function label(frame: mut<Frame>, id: StatementRef, step: boolean): Id<Label> {
    const known = frame.labels.lookup(id.position, step ? 1 : 0);
    if (known !== null) {
        return new Id<Label>(known);
    }
    const name = frame.link.tree.labels.add(new Label());
    frame.labels.insert(id.position, step ? 1 : 0, name.position);
    return name;
}

export function jump(frame: mut<Frame>, source: Source, id: StatementRef, again: boolean): void {
    if (again) {
        const row = source.body.statement(id);
        if (
            (is<Loop<Use>>(row.kind) &&
                (row.kind.step !== null || row.kind.testAfterBody || !quiet(frame, source, row.kind.onContinue))) ||
            (is<Traversal<Use, Suspension, ItemDelivery>>(row.kind) &&
                (!quiet(frame, source, row.kind.onContinue) || exhaustionWork(frame, source, row.kind)))
        ) {
            const step = label(frame, id, true);
            frame.statement(new Break(step));
            return;
        }
    }
    const target = label(frame, id, false);
    frame.statement(again ? new Continue(target) : new Break(target));
}

export function depart(frame: mut<Frame>, source: Source, transfer: Departure): void {
    enterCleanup(frame, source, transfer, null);
    arrive(frame, source, transfer.arrival, transfer.pending);
}

export function arrive(frame: mut<Frame>, source: Source, target: Arrival, pending: Pending): void {
    // JS try and finally carry the selected transfer through enclosing handlers.
    const reason = pending.reason;
    const id = pending.payload;
    if (is<BreakTo>(reason)) {
        jump(frame, source, reason.loop, false);
    } else if (is<ContinueAt>(reason)) {
        jump(frame, source, reason.loop, true);
    } else if (is<ReturnResult>(reason) || is<Closing>(reason)) {
        const result = id === null ? null : frame.homes.value(id);
        frame.statement(new Return(result));
    } else if (is<Raise>(reason)) {
        if (id === null) {
            throw new Error("Missing thrown payload");
        }
        const error = frame.homes.value(id);
        frame.statement(new Throw(error));
    }
}

export function usedLabel(frame: Frame, id: StatementRef, step: boolean): Id<Label> | null {
    const known = frame.labels.lookup(id.position, step ? 1 : 0);
    return known === null ? null : new Id<Label>(known);
}
