import type { List } from "@platform/list";
import { FieldPath, type Location } from "@program/targets/control/events";
import { kindList } from "@types/domains/domains";
import type { InstallValue } from "@program/targets/control/cleanup";
import { immediateInstall } from "../cleanup/entries.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Initializer, AppendRange, Cast, Coalesce, Conditional, Read } from "@core/bodies/expressions";
import type { Construct, ExpressionKind, Interpolate } from "@core/bodies/expressions";
import { Store } from "@core/bodies/statements";
import type { StatementKind } from "@core/bodies/statements";
import { BindingRef, samePoint } from "@core/bodies/structure";
import type { ExpressionRef, StatementRef } from "@core/bodies/structure";
import { Error, is } from "@platform/core";
import type { borrow, mut, uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Invocation } from "@program/targets/control/bodies";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeCall2 } from "../adapters/apply.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { movedOut } from "../slots/moved.js";
import { filled } from "../values/array.js";
import { runtimeExchangeplace } from "../../runtime/catalog.js";
import type { Expression } from "../../tree/expression.js";
import { Evaluate } from "../../tree/statement.js";

export const growsNot: uint32 = 0;

// The value of the store itself. Its calls stand where the store stands.
export const growsPlace: uint32 = 1;

// The arm takes the old content out of the place, appends to it and gives it to the store.
export const growsArm: uint32 = 2;

// The way from the value of a store to one of its results. Nothing is evaluated after a result on this way.
function resultOf(reading: Reading, from: ExpressionRef, wanted: ExpressionRef): uint32 {
    if (from.position === wanted.position) {
        return growsPlace;
    }
    const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(from).kind;
    if (is<Cast<Use>>(node)) {
        return node.numeric === null ? resultOf(reading, node.value.expression, wanted) : growsNot;
    }
    if (is<Conditional<Use>>(node)) {
        const yes = resultOf(reading, node.yes.expression, wanted) !== growsNot;
        return yes || resultOf(reading, node.no.expression, wanted) !== growsNot ? growsArm : growsNot;
    }
    if (is<Coalesce<Use>>(node)) {
        return resultOf(reading, node.fallback.expression, wanted) === growsNot ? growsNot : growsArm;
    }
    return growsNot;
}

// The form for a value whose permission names this store.
function formOf(reading: Reading, frame: Frame, store: StatementRef | null, id: ExpressionRef): uint32 {
    const growing = frame.growing;
    if (growing === null || store === null || store.position !== growing.store.position) {
        return growsNot;
    }
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(store).kind;
    if (!is<Store<Use>>(node)) {
        throw new Error("The grown place needs its store");
    }
    const way = resultOf(reading, node.value.expression, id);
    if (way !== growsPlace) {
        return way;
    }
    const event = eventAt(reading.body, node.replace);
    if (rowCount(frame.nativeRoutes) !== 0 || growsInside(reading, frame, id)) {
        return growsArm;
    }
    const replacement = outcomesAt(event, frame.contextAt(event)).replacement;
    if (replacement === null) {
        return growsPlace;
    }
    const entry = rowAt(reading.cleanup.entries, replacement.position);
    const work: borrow<InstallValue | null> = entry.install;
    if (work === null || !samePoint(work.at, node.install) || !immediateInstall(reading, entry, true)) {
        return growsArm;
    }
    return growsPlace;
}

export function growsInside(reading: Reading, frame: Frame, id: ExpressionRef): boolean {
    const growing = frame.growing;
    if (growing === null) {
        return false;
    }
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(growing.store).kind;
    return (
        is<Store<Use>>(node) &&
        !reading.body.expression(node.place.expression).type.same(reading.body.expression(id).type)
    );
}

export function fixedLiteral(reading: Reading, node: Construct<Use>): boolean {
    if (rowCount(node.parts) === 0 || reading.body.binding(node.receiver).storage.partial) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        if (!is<Initializer<Use>>(rowAt(node.parts, i))) {
            return false;
        }
    }
    return true;
}
export function emptyLiteral(frame: Frame, node: Construct<Use>, use: Use | null): boolean {
    if (
        rowCount(node.parts) !== 0 ||
        use === null ||
        !use.mode.owned() ||
        use.convert !== null ||
        frame.body.canSuspend ||
        frame.kept(node.receiver) ||
        frame.outer.at(node.receiver.position) !== 0
    ) {
        return false;
    }
    const receiver = frame.body.binding(node.receiver);
    const saved = use.save;
    return (
        frame.link.program.types.kind(receiver.type).same(kindList) &&
        !receiver.storage.partial &&
        !frame.link.layout.releasing.has(receiver.type) &&
        (saved === null || (saved.position === node.receiver.position && samePoint(use.handoff, use.observe)))
    );
}

export function growsList(reading: Reading, frame: Frame, id: ExpressionRef, node: Construct<Use>): uint32 {
    if (rowCount(node.parts) === 0 || frame.link.layout.releasing.requiresPlan(reading.body.expression(id).type)) {
        return growsNot;
    }
    const first = rowAt(node.parts, 0);
    return is<AppendRange<Use>>(first)
        ? formOf(reading, frame, eventAt(reading.body, first.install).giveTo, id)
        : growsNot;
}

export function growsOld(reading: Reading, frame: Frame, node: Store<Use>): uint32 {
    const previous = node.previous;
    return previous === null
        ? growsNot
        : formOf(reading, frame, eventAt(reading.body, previous.old).giveTo, node.value.expression);
}

export function growsText(reading: Reading, frame: Frame, id: ExpressionRef, node: Interpolate<Use>): uint32 {
    const growing = frame.growing;
    if (growing === null || rowCount(node.parts) === 0) {
        return growsNot;
    }
    const first = rowAt(node.parts, 0);
    const direct = formOf(reading, frame, eventAt(reading.body, first.observe).giveTo, id);
    if (direct !== growsNot) {
        return direct;
    }
    const row: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(growing.store).kind;
    const read: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(first.expression).kind;
    if (!is<Store<Use>>(row) || !is<Read>(read) || !is<BindingRef>(read.root)) {
        return growsNot;
    }
    const previous = row.previous;
    return previous !== null && previous.saved.position === read.root.position
        ? growsOld(reading, frame, row)
        : growsNot;
}

// A Mojo sum may be constructed in its destination while both operands are still borrowed.
function sameStorage(target: Location | null, source: Location | null): boolean {
    if (target === null || source === null) {
        return false;
    }
    const left = target.root;
    const right = source.root;
    if (is<BindingRef>(left)) {
        if (!is<BindingRef>(right) || left.position !== right.position) {
            return false;
        }
    } else if (is<BindingRef>(right) || !left.same(right)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(target.path) && i < rowCount(source.path); i += 1) {
        const a = rowAt(target.path, i);
        const b = rowAt(source.path, i);
        if (is<FieldPath>(a) && is<FieldPath>(b) && a.index !== b.index) {
            return false;
        }
    }
    return true;
}

function overlapping(reading: Reading, target: Use, source: Use): boolean {
    return (
        sameStorage(reading.body.place(target), reading.body.place(source)) ||
        sameStorage(target.wholeBacking, reading.body.place(source)) ||
        sameStorage(reading.body.place(target), source.wholeBacking) ||
        sameStorage(target.wholeBacking, source.wholeBacking)
    );
}

export function readsDestination(
    reading: Reading,
    frame: Frame,
    id: ExpressionRef,
    parts: List<Use>,
    receiver: Use | null,
): boolean {
    const growing = frame.growing;
    if (growing === null) {
        return false;
    }
    const row: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(growing.store).kind;
    if (!is<Store<Use>>(row) || resultOf(reading, row.value.expression, id) === growsNot) {
        return false;
    }
    const target: borrow<Use> = row.place;
    if (receiver !== null && overlapping(reading, target, receiver)) {
        return true;
    }
    for (let i: uint32 = 0; i < rowCount(parts); i += 1) {
        if (overlapping(reading, target, rowAt(parts, i))) {
            return true;
        }
    }
    return false;
}

export function heldPart(frame: mut<Frame>, value: ExpressionId): ExpressionId {
    const form = frame.link.tree.form(value);
    return form.literal || form.place.followed || form.place.projection !== null
        ? value
        : frame.temporary(value, false);
}

export function growTarget(frame: mut<Frame>, way: uint32, type: TypeId): ExpressionId {
    const growing = frame.growing;
    if (growing === null) {
        throw new Error("The grown place needs its store");
    }
    if (way !== growsArm) {
        return growing.place;
    }
    const empty = filled(frame, type, null);
    const taken = runtimeCall2(frame.link, runtimeExchangeplace, growing.place, empty);
    return frame.temporary(taken, false);
}

export function grown(
    frame: mut<Frame>,
    way: uint32,
    type: TypeId,
    target: ExpressionId,
    calls: IdList<Expression>,
): ExpressionId {
    for (let i: uint32 = 0; i < calls.count(); i += 1) {
        const call: Id<Expression> = calls.at(i);
        if (way === growsPlace) {
            frame.grown.append(call);
        } else {
            frame.statement(new Evaluate(call, true));
        }
    }
    return way === growsPlace ? target : movedOut(frame.link, type, target);
}

export function writeGrown(frame: mut<Frame>): boolean {
    if (frame.grown.count() === 0) {
        return false;
    }
    for (let i: uint32 = 0; i < frame.grown.count(); i += 1) {
        const call = frame.grown.at(i);
        frame.statement(new Evaluate(call, true));
    }
    frame.grown.clear();
    return true;
}
