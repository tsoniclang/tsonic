import { rowAt, rowCount } from "@platform/list";
import { Path, type Event, type Outcome, type Outcomes } from "@program/targets/control/events";
import { checkDelivery } from "../../selection/async.js";
import { operatorEqual, operatorOr } from "../../tree/operator.js";
import { contexts, directInstall, silentTransfer } from "../frame/events.js";
import { binary, integer, reference, type ExpressionId } from "../frame/expression.js";
import { Error, is, type borrow, type mut, type uint32 } from "@platform/core";
import type { BindingRef } from "@core/bodies/structure";
import type { NativeGroup } from "@program/targets/control/cleanup";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

export const completed: uint32 = 0;
export const failed: uint32 = 1;
export const left: uint32 = 2;
export const yes: uint32 = 3;
export const no: uint32 = 4;
export const exhausted: uint32 = 5;
export const closed: uint32 = 6;
export const replacement: uint32 = 7;

export function signal(row: Outcomes, kind: uint32): borrow<Outcome | null, row> {
    if (kind === completed) {
        return row.completed;
    }
    if (kind === failed) {
        return row.failed;
    }
    if (kind === left) {
        return row.left;
    }
    if (kind === yes) {
        return row.yes;
    }
    if (kind === no) {
        return row.no;
    }
    if (kind === exhausted) {
        return row.exhausted;
    }
    if (kind === closed) {
        return row.closed;
    }
    throw new Error("Missing native cleanup signal");
}

export function explicitWork(frame: Frame, source: Source, event: Event, kind: uint32): boolean {
    if (!event.reachable) {
        return false;
    }
    for (let i: uint32 = 0; i < contexts(event); i += 1) {
        const row = event.at(i);
        if (kind === replacement) {
            const key = row.replacement;
            if (key !== null && !directInstall(source.cleanup, key)) {
                return true;
            }
        } else {
            const outcome: borrow<Outcome | null> = signal(row, kind);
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
