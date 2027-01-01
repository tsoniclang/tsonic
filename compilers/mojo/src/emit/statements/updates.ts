import { refreshParts } from "../slots/split.js";
import { writtenSignal, signalReplacement } from "@program/targets/control/bodies";
import { bindParts, splitOwner, replace, storeInput } from "./stores.js";
import { checkedOperation, checkSplit } from "./exits.js";
import { complete } from "../cleanup/entries.js";
import { BindingRef, type StatementRef } from "@core/bodies/structure";
import { decide, failing, handled } from "../frame/signals.js";
import { impossibleSignal, type Invocation, type Storage } from "@program/targets/control/bodies";
import { movedOut } from "../slots/moved.js";
import { kindSlice } from "@types/domains/domains";
import { runtimeFirstpart, runtimeSecondpart, runtimeCheckindex } from "../../runtime/catalog.js";
import { runtimeCall2, runtimeCall3 } from "../adapters/apply.js";
import { method0, integer, negated, type ExpressionId } from "../frame/expression.js";
import { Destructure, PatternCheck, Store, Update, Split } from "@core/bodies/statements";
import { Impossible, type Outcome, type Suspension, type Use } from "@program/targets/control/events";
import { growsNot, growsOld, writeGrown } from "../expressions/growth.js";
import { Growing } from "../frame/frame.js";
import { save, settle } from "../expressions/places.js";
import { If } from "../../tree/statement.js";
import { type Frame } from "../frame/frame.js";
import { counted, viewed } from "../adapters/view.js";
import { plainType } from "../../layout/shape.js";
import { armOut } from "../values/arm.js";
import {
    type ExpressionKind,
    Projection,
    Field,
    SharedField,
    Read,
    Literal,
    Scalar,
    Cast,
} from "@core/bodies/expressions";
import { required, writeUse } from "../expressions/expression.js";
import { type borrow, is, type mut } from "@platform/core";
import { outcomesAt, eventAt } from "../frame/events.js";
import type { Reading } from "../frame/source.js";
import { deviceSplit } from "../adapters/slice.js";
import { arithmetic } from "../values/number.js";
import { presentTest } from "../values/union.js";
import { Member, Reference, type Receiver, Take } from "../../tree/expression.js";

export function writeDestructure(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Destructure<Use>): void {
    const value = required(reading, frame, node.source);
    // The parts leave their owner one by one, so the owner itself is not moved.
    const moved = frame.link.tree.expressions.at(value);
    const named = is<Take>(moved) ? moved.place : value;
    const base = node.source.save !== null ? named : frame.temporary(value, !node.source.mode.owned());
    const count = node.count;
    if (count !== null) {
        const size = counted(frame.link, base);
        settle(reading, frame, count, size);
    }
    const skipped = node.skipped;
    if (skipped !== null && node.source.mode.owned()) {
        splitOwner(reading, frame, node, base, skipped);
        complete(reading, frame, node.complete);
        return;
    }
    bindParts(reading, frame, node, base);
    complete(reading, frame, node.complete);
}

export function writePatternCheck(
    reading: Reading,
    frame: mut<Frame>,
    id: StatementRef,
    node: PatternCheck<Use>,
): void {
    const count = required(reading, frame, node.limit);
    const index = integer(frame.link.tree, node.index);
    const event = eventAt(reading.body, node.check);
    const failed: borrow<Outcome | null> = outcomesAt(event, frame.contextAt(event)).failed;
    if (failed !== null && is<Impossible>(failed)) {
        failing(reading, frame, event, impossibleSignal);
    } else if (failed !== null) {
        const site = frame.link.place(reading.body.site(event.point));
        const check = runtimeCall3(frame.link, runtimeCheckindex, index, count, site);
        checkedOperation(reading, frame, event, check, null);
    }
    complete(reading, frame, node.check);
    const delivery = node.delivery;
    if (delivery !== null) {
        const input = frame.local(delivery.staged);
        const union = reading.body.binding(delivery.staged).type;
        const target = reading.body.binding(delivery.binding).type;
        const taken = movedOut(frame.link, union, input);
        const value = union.same(target) ? taken : armOut(frame.link, union, target, taken);
        settle(reading, frame, delivery.binding, value);
        complete(reading, frame, delivery.acquire);
    }
}

// The calls of a place that grows stand instead of the store.
function storeValue(
    reading: Reading,
    frame: mut<Frame>,
    node: Store<Use>,
    place: ExpressionId,
    observed: ExpressionId,
): void {
    frame.growing = null;
    if (writeGrown(frame)) {
        const event = eventAt(reading.body, node.replace);
        if (outcomesAt(event, frame.contextAt(event)).replacement !== null) {
            handled(reading, frame, event, signalReplacement, writtenSignal);
        }
        complete(reading, frame, node.install);
        return;
    }
    const value = storeInput(reading, frame, node, observed);
    if (!replace(reading, frame, node, place, value)) {
        complete(reading, frame, node.install);
    }
    refreshParts(reading, frame, reading.body.place(node.place));
}

export function writeStore(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Store<Use>): void {
    let place = required(reading, frame, node.place);
    const loan = frame.link.tree.form(place).place.projection;
    if (!node.value.mode.owned() && loan !== null) {
        // The store changes the loan itself, not the place that it lends.
        place = loan.pointer;
    }
    const previous = node.previous;
    const packed = frame.packed(place) !== null;
    frame.growing = packed || !node.value.mode.owned() ? null : new Growing(id, place);
    if (previous !== null) {
        const target = frame.link.tree.expressions.at(place);
        const fixed =
            is<Reference>(target) || (is<Member>(target) && is<Receiver>(frame.link.tree.expressions.at(target.value)));
        if (!packed && !fixed) {
            place = frame.temporary(place, true);
            frame.growing = node.value.mode.owned() ? new Growing(id, place) : null;
        }
        if (growsOld(reading, frame, node) === growsNot) {
            const row = reading.body.binding(previous.saved);
            const copy = row.mode.owned() && !plainType(reading.program, row.type);
            const old = copy ? method0(frame.link.tree, place, "copy") : place;
            settle(reading, frame, previous.saved, old);
        }
        complete(reading, frame, previous.old);
    }
    const condition = node.condition;
    if (condition === null) {
        const observed = writeUse(reading, frame, node.value);
        if (observed === null) {
            return;
        }
        storeValue(reading, frame, node, place, observed);
        return;
    }
    const old = frame.temporary(place, !packed);
    frame.growing = null;
    complete(reading, frame, condition.old);
    let test = old;
    if (condition.presence) {
        const type = reading.body.expression(node.place.expression).type;
        test = presentTest(frame.link, type, old, false);
    }
    if (!condition.when) {
        test = negated(frame.link.tree, test);
    }
    decide(reading, frame, condition.decision);
    frame.begin();
    const observed = writeUse(reading, frame, node.value);
    if (observed !== null) {
        storeValue(reading, frame, node, packed ? place : old, observed);
    }
    const body = frame.end();
    frame.statement(new If(test, body, null));
    complete(reading, frame, condition.decision);
}

// Structural evaluation only. Calls, selected places and waits may invalidate the old value.
function scalarInput(reading: Reading, use: Use): boolean {
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(use.expression).kind;
    if (is<Cast<Use>>(kind)) {
        return kind.numeric !== null && scalarInput(reading, kind.value);
    }
    if (is<Scalar<Use>>(kind)) {
        const right: borrow<Use | null> = kind.right;
        return scalarInput(reading, kind.left) && (right === null || scalarInput(reading, right));
    }
    return is<Literal>(kind) || is<Read>(kind);
}

// The checked scalar save may share an unaliased local register across the right operand.
function privateUpdate(reading: Reading, frame: Frame, node: Update<Use>, saved: BindingRef): boolean {
    const place = reading.body.expression(node.place.expression);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = place.kind;
    if (!is<Read>(kind) || !is<BindingRef>(kind.root)) {
        return false;
    }
    const source = reading.body.binding(kind.root);
    const destination = reading.body.binding(saved);
    if (!source.mode.owned() || !source.type.same(destination.type) || source.declaration === null) {
        return false;
    }
    const current: borrow<Storage> = source.storage;
    const next: borrow<Storage> = destination.storage;
    return (
        !current.addressRequired &&
        !current.captured &&
        !current.sharedCell &&
        !current.suspended &&
        !current.escapes &&
        !frame.link.names.families.groups.storedLoan(current) &&
        !current.requiresBacking &&
        !frame.kept(kind.root) &&
        !next.addressRequired &&
        !next.captured &&
        !next.sharedCell &&
        !next.suspended &&
        !next.escapes &&
        !next.requiresBacking &&
        !frame.kept(saved)
    );
}

export function writeUpdate(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Update<Use>): void {
    const place = required(reading, frame, node.place);
    const base = reading.body.expression(node.place.expression);
    const projection: borrow<ExpressionKind<Use, Invocation, Suspension>> = base.kind;
    let direct = is<Read>(projection);
    if (is<Projection<Use>>(projection)) {
        direct =
            (is<Field>(projection.part) || is<SharedField>(projection.part)) &&
            is<Read>(reading.body.expression(projection.base.expression).kind);
    }
    const simple = scalarInput(reading, node.right);
    const packed = frame.packed(place) !== null;
    const target = direct || packed ? place : frame.temporary(place, true);
    const saved = node.saved;
    let left = target;
    if (saved !== null) {
        if (
            !packed &&
            is<Reference>(frame.link.tree.expressions.at(target)) &&
            privateUpdate(reading, frame, node, saved)
        ) {
            frame.bind(saved, target);
        } else {
            left = save(reading, frame, saved, target);
        }
    } else if (packed || !simple) {
        left = frame.temporary(target, false);
    }
    complete(reading, frame, node.old);
    const right = required(reading, frame, node.right);
    const event = eventAt(reading.body, node.compute);
    const site = event.check === null ? null : frame.link.place(reading.body.site(event.point));
    const computed = arithmetic(frame.link, node.operation, left, right, site);
    const type = reading.body.expression(node.place.expression).type;
    const value = checkedOperation(reading, frame, event, computed, type);
    complete(reading, frame, node.compute);
    if (!replace(reading, frame, node, target, value)) {
        complete(reading, frame, node.install);
    }
}

export function writeSplit(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Split<Use>): void {
    const source = required(reading, frame, node.source);
    const type = reading.body.expression(node.source.expression).type;
    const base = frame.temporary(source, !reading.program.types.kind(type).same(kindSlice));
    const at = required(reading, frame, node.at);
    const point = frame.temporary(at, false);
    if (frame.link.inDevice()) {
        deviceSplit(reading, frame, node, base, point);
        complete(reading, frame, node.end);
        return;
    }
    checkSplit(reading, frame, node.begin, base, point);
    const view = viewed(frame.link, type, base);
    const left = runtimeCall2(frame.link, runtimeFirstpart, view, point);
    settle(reading, frame, node.left, left);
    const right = runtimeCall2(frame.link, runtimeSecondpart, view, point);
    settle(reading, frame, node.right, right);
    complete(reading, frame, node.end);
}
