import {
    type Signal,
    type Disposition,
    nativeSignal,
    impossibleSignal,
    signalCompleted,
} from "@program/targets/control/bodies";
import { type List, rowAt, rowCount } from "@platform/list";
import { Path, Impossible, type Event, type Outcome } from "@program/targets/control/events";
import { checkDelivery } from "../../selection/async.js";
import { operatorEqual, operatorOr } from "../../tree/operator.js";
import { finalizerEntry, contexts, directInstall, silentTransfer } from "../frame/events.js";
import { binary, integer, reference, type ExpressionId } from "../frame/expression.js";
import { Error, is, type borrow, type mut, type uint32 } from "@platform/core";
import type { BindingRef } from "@core/bodies/structure";
import { NativeGroup } from "@program/targets/control/cleanup";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

export function account(
    frame: mut<Frame>,
    event: Event,
    row: uint32 | NativeGroup,
    kind: Signal,
    how: Disposition,
): void {
    const index = is<NativeGroup>(row) ? row.representative : row;
    const answer = event.at(index);
    if (kind.replacing()) {
        if (answer.replacement !== null) {
            frame.emission.handle(event, row, kind, how);
        }
        return;
    }
    const outcome: borrow<Outcome | null> = kind.outcome(answer);
    if (outcome !== null) {
        frame.emission.handle(event, row, kind, is<Impossible>(outcome) ? impossibleSignal : how);
    }
}

export function nativeStep(frame: mut<Frame>, source: Source, event: Event, kind: Signal): void {
    if (!event.reachable) {
        return;
    }
    if (contexts(event) === 1) {
        account(frame, event, 0, kind, nativeSignal);
        return;
    }
    if (frame.active === null) {
        const root = finalizerEntry(source.body, source.body.root);
        account(frame, event, event.index(root.at(0).context), kind, nativeSignal);
        return;
    }
    const groups = source.cleanup.nativeGroups(event);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        account(frame, event, rowAt(groups, i), kind, nativeSignal);
    }
}

// Only a local fallthrough, including a native finally, belongs to the node syntax.
// Failure, branch choice, transfer, closing and replacement have their own writers.
export function fallthrough(frame: mut<Frame>, source: Source, events: List<Event>): void {
    for (let i: uint32 = 0; i < rowCount(events); i += 1) {
        const event = rowAt(events, i);
        if (!explicitWork(frame, source, event, signalCompleted)) {
            nativeStep(frame, source, event, signalCompleted);
        }
    }
}

export function explicitWork(frame: Frame, source: Source, event: Event, kind: Signal): boolean {
    if (!event.reachable) {
        return false;
    }
    for (let i: uint32 = 0; i < contexts(event); i += 1) {
        const row = event.at(i);
        if (kind.replacing()) {
            const key = row.replacement;
            if (key !== null && !directInstall(source.cleanup, key)) {
                return true;
            }
        } else {
            const outcome: borrow<Outcome | null> = kind.outcome(row);
            if (is<Path>(outcome) && !silentTransfer(source, outcome.transfer, frame)) {
                return true;
            }
        }
    }
    return false;
}

export function canFail(event: Event): boolean {
    for (let i: uint32 = 0; i < contexts(event); i += 1) {
        if (is<Path>(event.at(i).failed)) {
            return true;
        }
    }
    return false;
}

export function payload(event: Event): BindingRef | null {
    let result: BindingRef | null = null;
    let found = false;
    for (let i: uint32 = 0; i < contexts(event); i += 1) {
        const outcome: borrow<Outcome | null> = event.at(i).left;
        if (is<Path>(outcome)) {
            const next = outcome.transfer.pending.payload;
            if (found && (next === null ? result !== null : result === null || result.position !== next.position)) {
                throw new Error("Inconsistent binding for the same exiting operand");
            }
            result = next;
            found = true;
        }
    }
    return result;
}

export function checkResults(frame: mut<Frame>, source: Source, event: Event): void {
    for (let i: uint32 = 0; i < contexts(event); i += 1) {
        frame.link.report(checkDelivery(source.program, source.layout, event.at(i), event.site));
    }
}

export function member(frame: mut<Frame>, event: Event, group: NativeGroup): ExpressionId {
    const active = frame.active;
    if (active === null) {
        throw new Error("Expected a lexical finalizer for grouped cleanup");
    }
    const selector = frame.selector(active);
    const tag = reference(frame.link.tree, selector);
    const first = event.at(rowAt(group.indices, 0));
    const index = integer(frame.link.tree, rowAt(first.context.waiting, 0).entry);
    let test = binary(frame.link.tree, operatorEqual, tag, index);
    for (let i: uint32 = 1; i < rowCount(group.indices); i += 1) {
        const row = event.at(rowAt(group.indices, i));
        const value = integer(frame.link.tree, rowAt(row.context.waiting, 0).entry);
        const equal = binary(frame.link.tree, operatorEqual, tag, value);
        test = binary(frame.link.tree, operatorOr, test, equal);
    }
    return test;
}
