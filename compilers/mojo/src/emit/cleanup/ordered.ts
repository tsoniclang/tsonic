import { ReturnValue, Declare, Sequence, type StatementKind } from "@core/bodies/statements";
import { type StatementRef, Enter, type Point, BindingRef, type ScopeRef } from "@core/bodies/structure";
import {
    EntryKey,
    type Use,
    type Suspension,
    type ItemDelivery,
    type Departure,
} from "@program/targets/control/events";
import { needsFrame } from "../../selection/frames.js";
import { EndValue, type Entry, Ordered, type OrderedStart } from "@program/targets/control/cleanup";
import { Task } from "@program/targets/control/bodies";
import { method0 } from "../frame/expression.js";
import { is, Error, type borrow, type uint32, type mut } from "@platform/core";
import type { Installation } from "../statements/stores.js";
import { passThrough, onFailure } from "../statements/exits.js";
import type { Reading } from "../frame/source.js";
import { rowAt, rowCount } from "@platform/list";
import { If, Protect } from "../../tree/statement.js";
import { applyChanges, orderedEnd, sampled } from "./ends.js";
import type { Frame } from "../frame/frame.js";

export function writeOrdered(
    reading: Reading,
    frame: mut<Frame>,
    entry: Entry,
    start: OrderedStart,
    installation: Installation | null,
): void {
    const scope = entry.scope;
    if (scope === null) {
        throw new Error("Ordered cleanup without scope");
    }
    const terminal = frame.terminal;
    if (terminal !== null && terminal.position === scope.position) {
        return;
    }
    const region = rowAt(reading.cleanup.regions, scope.position);
    if (region === null || !is<Ordered>(region.form)) {
        throw new Error("Missing ordered cleanup region");
    }
    const failure: borrow<Departure | null> = entry.onFailure;
    if (failure !== null && !passThrough(reading, frame, failure)) {
        frame.begin();
    }
    suffix(reading, frame, region.form, start.index, installation);
    if (failure !== null && !passThrough(reading, frame, failure)) {
        const body = frame.end();
        const handler = onFailure(reading, frame, failure, installation);
        frame.statement(new Protect(body, handler, null));
    }
}

function suffix(
    reading: Reading,
    frame: mut<Frame>,
    order: Ordered,
    start: uint32,
    installation: Installation | null,
): void {
    for (let i = start; i < rowCount(order.ends); i += 1) {
        const end = rowAt(order.ends, i);
        const protect = end.fails && i + 1 < rowCount(order.ends);
        if (protect) {
            frame.begin();
        }
        const flag = end.condition;
        if (flag !== null) {
            frame.begin();
        }
        applyChanges(frame, end.before);
        orderedEnd(reading, frame, end, installation);
        if (flag !== null) {
            const body = frame.end();
            const condition = sampled(frame, flag);
            frame.statement(new If(condition, body, null));
        }
        if (protect) {
            const body = frame.end();
            frame.begin();
            suffix(reading, frame, order, i + 1, installation);
            const rest = frame.end();
            frame.statement(new Protect(body, null, rest));
            return;
        }
    }
}

export function terminalScope(reading: Reading, frame: Frame): ScopeRef | null {
    if (!is<Task>(reading.body.form)) {
        return null;
    }
    const root: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(reading.body.root).kind;
    if (!is<Sequence>(root)) {
        return null;
    }
    const region = rowAt(reading.cleanup.regions, root.scope.position);
    if (region === null || !is<Ordered>(region.form) || rowCount(region.initial) !== 0) {
        return null;
    }
    const order: borrow<Ordered> = region.form;
    if (rowCount(order.ends) === 0) {
        return null;
    }
    for (let i: uint32 = 0; i < rowCount(order.ends); i += 1) {
        const end = rowAt(order.ends, i);
        if (
            end.activeFrom === null ||
            end.condition !== null ||
            rowCount(end.before) !== 0 ||
            !is<EndValue>(end.work)
        ) {
            return null;
        }
        const id = end.work.value.root;
        if (!is<BindingRef>(id) || rowCount(end.work.value.path) !== 0) {
            return null;
        }
        const field = rowAt(frame.storage, id.position);
        if (!field.guarded || field.field === null) {
            return null;
        }
    }
    for (let i: uint32 = 0; i < rowCount(reading.cleanup.entries); i += 1) {
        const entry = rowAt(reading.cleanup.entries, i);
        const scope = entry.scope;
        if (scope === null || scope.position !== root.scope.position || !is<OrderedStart>(entry.start)) {
            continue;
        }
        const failure: borrow<Departure | null> = entry.onFailure;
        if (failure !== null && !passThrough(reading, frame, failure)) {
            return null;
        }
    }
    return root.scope;
}

export function writeTerminal(reading: Reading, frame: mut<Frame>, scope: ScopeRef): void {
    const region = rowAt(reading.cleanup.regions, scope.position);
    if (region === null || !is<Ordered>(region.form)) {
        throw new Error("Missing ordered task root");
    }
    terminalEnds(reading, frame, region.form, 0);
}
function terminalEnds(reading: Reading, frame: mut<Frame>, order: Ordered, first: uint32): void {
    for (let i = first; i < rowCount(order.ends); i += 1) {
        const end = rowAt(order.ends, i);
        if (!is<EndValue>(end.work)) {
            throw new Error("Missing terminal value");
        }
        const id = end.work.value.root;
        if (!is<BindingRef>(id)) {
            throw new Error("Missing terminal field");
        }
        const protect = end.fails && i + 1 < rowCount(order.ends);
        if (protect) {
            frame.begin();
        }
        const place = frame.home(id);
        const occupied = method0(frame.link.tree, place, "there");
        frame.begin();
        orderedEnd(reading, frame, end, null);
        const release = frame.end();
        frame.statement(new If(occupied, release, null));
        if (protect) {
            const body = frame.end();
            frame.begin();
            terminalEnds(reading, frame, order, i + 1);
            const rest = frame.end();
            frame.statement(new Protect(body, null, rest));
            return;
        }
    }
}

export function lexicalEnds(reading: Reading, frame: Frame, root: Sequence): uint32 {
    if (needsFrame(reading.body) || is<Task>(reading.body.form)) {
        return 0;
    }
    const region = rowAt(reading.cleanup.regions, root.scope.position);
    if (region === null || !is<Ordered>(region.form) || rowCount(region.initial) !== 0) {
        return 0;
    }
    const order: borrow<Ordered> = region.form;
    const count = rowCount(order.ends);
    if (count === 0) {
        return 0;
    }
    let throwing: uint32 = 0;
    for (let i: uint32 = 0; i < count; i += 1) {
        const end = rowAt(order.ends, i);
        if (end.fails) {
            throwing += 1;
        }
        if (end.activeFrom === null || end.condition !== null || rowCount(end.before) !== 0) {
            return 0;
        }
    }
    const size = rowCount(root.children);
    if (throwing > 1 && size !== 0) {
        // Mojo 1.3 crashes on a return through nested throwing finally blocks.
        const last = reading.body.statement(rowAt(root.children, size - 1));
        if (last.reachable && is<ReturnValue<Use>>(last.kind)) {
            return 0;
        }
    }
    let exits: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(reading.cleanup.entries); i += 1) {
        const entry = rowAt(reading.cleanup.entries, i);
        const scope = entry.scope;
        if (scope === null || scope.position !== root.scope.position || !is<OrderedStart>(entry.start)) {
            continue;
        }
        const failure: borrow<Departure | null> = entry.onFailure;
        const next = entry.success;
        if (
            is<EntryKey>(next) ||
            entry.install !== null ||
            rowCount(entry.changes) !== 0 ||
            rowCount(entry.sample) !== 0 ||
            (failure !== null && !passThrough(reading, frame, failure))
        ) {
            return 0;
        }
        exits += 1;
    }
    if (exits < 2) {
        return 0;
    }
    // An ordered interval can be a native finally only at a lexical boundary.
    let remaining = count - startsHere(reading, order, count, null);
    for (let i: uint32 = 0; remaining !== 0 && i < rowCount(root.children); i += 1) {
        const opened = startsHere(reading, order, remaining, rowAt(root.children, i));
        remaining -= opened;
    }
    return remaining === 0 ? count : 0;
}

function startsHere(reading: Reading, order: Ordered, remaining: uint32, child: StatementRef | null): uint32 {
    let count: uint32 = 0;
    while (count < remaining) {
        const start: Enter | Point | null = rowAt(order.ends, remaining - count - 1).activeFrom;
        if (start === null) {
            break;
        }
        if (is<Enter>(start)) {
            if (child !== null) {
                break;
            }
        } else {
            const node = start.node;
            if (
                child === null ||
                !is<StatementRef>(node) ||
                node.owner.serial !== child.owner.serial ||
                node.position !== child.position
            ) {
                break;
            }
            const form: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(child).kind;
            if (!is<Declare<Use>>(form) || form.complete.phase !== start.phase) {
                break;
            }
        }
        count += 1;
    }
    return count;
}

export function beginIntervals(
    reading: Reading,
    frame: mut<Frame>,
    scope: ScopeRef,
    remaining: uint32,
    child: StatementRef | null,
): uint32 {
    const region = rowAt(reading.cleanup.regions, scope.position);
    if (region === null || !is<Ordered>(region.form)) {
        throw new Error("Missing ordered scope at interval start");
    }
    const count = startsHere(reading, region.form, remaining, child);
    for (let i: uint32 = 0; i < count; i += 1) {
        frame.begin();
    }
    return remaining - count;
}

export function endIntervals(reading: Reading, frame: mut<Frame>, scope: ScopeRef): void {
    const region = rowAt(reading.cleanup.regions, scope.position);
    if (region === null || !is<Ordered>(region.form)) {
        throw new Error("Missing ordered scope at interval end");
    }
    const order: borrow<Ordered> = region.form;
    for (let i: uint32 = 0; i < rowCount(order.ends); i += 1) {
        const end = rowAt(order.ends, i);
        const body = frame.end();
        frame.begin();
        orderedEnd(reading, frame, end, null);
        const after = frame.end();
        if (after.count === 0) {
            for (let j: uint32 = 0; j < body.count; j += 1) {
                const part = frame.link.tree.statement(body, j);
                frame.statement(part);
            }
        } else {
            frame.statement(new Protect(body, null, after));
        }
    }
}
