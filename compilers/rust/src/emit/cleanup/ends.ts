import { type CleanupInput, RangeCall } from "./entries.js";
import { Sequence, type StatementKind } from "@core/bodies/statements";
import {
    type Change,
    type ItemDelivery,
    ReturnResult,
    type Suspension,
    type Use,
} from "@program/targets/control/events";
import { ConstructorBody } from "@program/targets/control/bodies";
import { assembleReceiver } from "../expressions/construction.js";
import { eventAt, returningReceiver } from "../frame/events.js";
import { PendingPart, Truth } from "../../tree/expression.js";
import { Assign, Branch, Destroy, End as EndCall, type EndFailure } from "../../tree/statement.js";
import type { Source } from "../frame/source.js";
import { Error, type borrow, is, type mut, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import { type End, EndOffer, EndRange, EndValue } from "@program/targets/control/cleanup";
import { BindingRef, samePoint } from "@core/bodies/structure";
import { location, ownerValue } from "../expressions/places.js";
import type { ExpressionId, Frame } from "../frame/frame.js";

// The end of a value with a known expression, such as the old value that an exchange has given.
export function endHeld(frame: mut<Frame>, page: Source, end: EndValue, failed: EndFailure, value: ExpressionId): void {
    const executor = page.layout.releaseExecutor(end.type) !== null;
    if (failed === null && !page.layout.releasing.throws(end.type)) {
        const native = page.layout.drops(page.program, end.type) || !page.layout.ends(end.type);
        frame.statement(new Destroy(value, native, executor));
    } else {
        frame.statement(new EndCall(value, failed, executor));
    }
}

// The end of one selected value.
export function writeEnd(frame: mut<Frame>, page: Source, end: End, failed: EndFailure, input: CleanupInput): void {
    if (is<EndValue>(end)) {
        const child = input;
        const root = end.value.root;
        if (
            is<BindingRef>(child) &&
            is<BindingRef>(root) &&
            root.position === child.position &&
            rowCount(end.value.path) === 0
        ) {
            frame.statement(new EndCall(null, failed, false));
            return;
        }
        const form = page.body.form;
        const assembled = frame.assembled;
        if (
            !assembled &&
            is<ConstructorBody>(form) &&
            is<BindingRef>(root) &&
            form.receiver.position === root.position &&
            rowCount(end.value.path) === 0
        ) {
            // The parts were written on ways that only this end's own test brings together.
            assembleReceiver(frame, page, true);
        }
        let value =
            is<BindingRef>(root) && rowCount(end.value.path) === 0
                ? ownerValue(frame, root, true, false)
                : location(frame, page, end.value);
        const active = frame.context;
        if (frame.insideFinalizer && active !== null && is<BindingRef>(root) && rowCount(end.value.path) === 0) {
            const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(active.body).kind;
            if (is<Sequence>(node)) {
                const enter = eventAt(page.body, node.enter).at(active.context);
                const pending = rowAt(enter.context.waiting, 0).pending;
                const held = pending.payload;
                if (
                    is<ReturnResult>(pending.reason) &&
                    held !== null &&
                    held.position === root.position &&
                    !returningReceiver(page.body, pending)
                ) {
                    frame.usesPending = true;
                    const name = frame.name(held);
                    value = frame.expression(new PendingPart(active.body.position, name));
                }
            }
        }
        endHeld(frame, page, end, failed, value);
        frame.assembled = assembled;
    } else if (is<EndOffer>(end)) {
        const action = new EndCall(null, failed, false);
        frame.statement(action);
    } else if (is<EndRange>(end)) {
        if (!is<RangeCall>(input) || !samePoint(input.at, end.bounds)) {
            throw new Error("Range end has no matching Rust invocation");
        }
        let action = new EndCall(input.value, failed, false);
        action.range = true;
        frame.statement(action);
    } else {
        const value = frame.local(end.binding);
        frame.statement(new Destroy(value, true, false));
    }
}

export function applyChanges(frame: mut<Frame>, changes: List<Change>): void {
    for (let i: uint32 = 0; i < rowCount(changes); i += 1) {
        const change = rowAt(changes, i);
        const target = frame.flag(change.guard);
        const value = frame.expression(new Truth(change.value));
        const except = change.unless;
        if (except === null) {
            frame.statement(new Assign(target, value));
        } else {
            const key = frame.flag(except);
            const test = frame.tree.read(key);
            frame.begin();
            frame.statement(new Assign(target, value));
            const no = frame.end();
            frame.begin();
            const yes = frame.end();
            frame.statement(new Branch(test, yes, no));
        }
    }
}
