import { rowAt, rowCount } from "@platform/list";
import { EntryKey, Path } from "@program/targets/control/events";
import { checkDelivery } from "../../selection/async.js";
import { operatorEqual, operatorOr } from "../../tree/operator.js";
import { If } from "../../tree/statement.js";
import { contexts, directInstall, silentTransfer } from "../frame/events.js";
import { binary, integer, reference } from "../frame/expression.js";
import { enterCleanup, onExit } from "./entries.js";
import { Error, is, type borrow, type mut, type uint32 } from "@platform/core";
import type { BindingRef } from "@core/bodies/structure";
import type { NativeGroup } from "@program/targets/control/cleanup";
import type { Event, Outcome, Outcomes } from "@program/targets/control/events";
import type { Block } from "../../tree/block.js";
import type { ExpressionId } from "../frame/expression.js";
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

function signal(row: Outcomes, kind: uint32): borrow<Outcome | null, row> {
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

function perform(frame: mut<Frame>, source: Source, row: Outcomes, kind: uint32, installation: Block | null): void {
    if (kind !== replacement) {
        onExit(frame, source, signal(row, kind));
        return;
    }
    const key = row.replacement;
    if (key !== null && is<EntryKey>(source.cleanup.first(key))) {
        enterCleanup(frame, source, key, installation);
    } else if (installation !== null) {
        for (let i: uint32 = 0; i < installation.count; i += 1) {
            const item = frame.link.tree.identity(installation, i);
            frame.include(item);
        }
    }
}

function member(frame: mut<Frame>, event: Event, group: NativeGroup): ExpressionId {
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

export function writeSignal(
    frame: mut<Frame>,
    source: Source,
    event: Event,
    kind: uint32,
    installation: Block | null,
): void {
    if (!event.reachable) {
        return;
    }
    if (contexts(event) === 1) {
        perform(frame, source, event.at(0), kind, installation);
        return;
    }
    if (frame.active === null) {
        const index = event.index(frame.initial);
        perform(frame, source, event.at(index), kind, installation);
        return;
    }
    const groups = source.cleanup.nativeGroups(event);
    if (rowCount(groups) === 1) {
        perform(frame, source, event.at(rowAt(groups, 0).representative), kind, installation);
        return;
    }
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        frame.enter();
        perform(frame, source, event.at(group.representative), kind, installation);
        const items = frame.leave();
        if (items.count() !== 0) {
            const condition = member(frame, event, group);
            const body = frame.link.tree.block(items);
            frame.statement(new If(condition, body, null));
        }
    }
}
