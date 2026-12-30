import { AppendRange, Cast, Coalesce, Conditional, type Construct } from "@core/bodies/expressions";
import { Store } from "@core/bodies/statements";
import type { Location, Use } from "@program/targets/control/events";
import { kindArray } from "@types/domains/domains";
import { BindingRef, type ExpressionRef } from "@core/bodies/structure";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { IdList } from "@base/identity/list";
import { Address, Builtin, type Expression, Grown, Vector, Extract, Payload } from "../../tree/expression.js";
import { smallLiteral } from "../../tree/literal.js";
import { Evaluate, Hold } from "../../tree/statement.js";
import { type ExpressionId, type Frame, Growing } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { Type } from "../../tree/type.js";
import { onlyInstalls } from "../cleanup/entries.js";
import { FieldPath } from "@program/targets/control/events";

export const growsNot: uint32 = 0;
// The value of the store itself. The suffix is appended where the store replaces its place.
export const growsPlace: uint32 = 1;
// One arm of the value. The arm takes the old content out of the place and appends to it.
export const growsArm: uint32 = 2;

// The way from the value of a store to one of its results. Nothing is evaluated after a result on this way.
function resultOf(page: Source, from: ExpressionRef, wanted: ExpressionRef): uint32 {
    if (from.position === wanted.position) {
        return growsPlace;
    }
    const row = page.body.expression(from);
    if (is<Cast<Use>>(row.kind)) {
        return row.kind.numeric === null ? resultOf(page, row.kind.value.expression, wanted) : growsNot;
    }
    if (is<Conditional<Use>>(row.kind)) {
        const yes = resultOf(page, row.kind.yes.expression, wanted) !== growsNot;
        return yes || resultOf(page, row.kind.no.expression, wanted) !== growsNot ? growsArm : growsNot;
    }
    if (is<Coalesce<Use>>(row.kind)) {
        return resultOf(page, row.kind.fallback.expression, wanted) === growsNot ? growsNot : growsArm;
    }
    return growsNot;
}

// Whether this list may extend the place of the current store. Shared names that store at the leading spread.
export function growsAt(frame: Frame, page: Source, id: ExpressionRef, node: Construct<Use>): uint32 {
    const growing = frame.growing;
    if (growing === null || rowCount(node.parts) === 0) {
        return growsNot;
    }
    const first = rowAt(node.parts, 0);
    if (!is<AppendRange<Use>>(first)) {
        return growsNot;
    }
    const store = eventAt(page.body, first.install).giveTo;
    if (store === null || store.position !== growing.store.position) {
        return growsNot;
    }
    const row = page.body.statement(store);
    if (!is<Store<Use>>(row.kind)) {
        throw new Error("The grown place needs its store");
    }
    const target: borrow<Use> = row.kind.place;
    const place: borrow<Location | null> = target.place;
    const root = place === null ? null : place.root;
    if (is<BindingRef>(root) && frame.tree.bindings.at(frame.name(root)).manual) {
        return growsNot;
    }
    const way = resultOf(page, row.kind.value.expression, id);
    const replacement = outcomesAt(page.body, eventAt(page.body, row.kind.replace), frame.context).replacement;
    const same = page.body.expression(target.expression).type.same(page.body.expression(id).type);
    return way === growsPlace && (!same || (replacement !== null && !onlyInstalls(page, replacement))) ? growsArm : way;
}

function appended(frame: mut<Frame>, target: ExpressionId, name: string, inputs: IdList<Expression>): ExpressionId {
    let args = new IdList<Expression>();
    args.append(frame.expression(new Address(target, true, false)));
    for (let i: uint32 = 0; i < inputs.count(); i += 1) {
        args.append(inputs.at(i));
    }
    const run = frame.tree.expressions.run(args);
    return frame.expression(new Builtin(name, run, false));
}

// The leading spread lends the content that grows. Where the place holds a union, that content is one arm of it.
export function growFrom(frame: mut<Frame>, value: ExpressionId): void {
    const growing = frame.growing;
    const loan = frame.tree.expressions.at(value);
    if (growing === null || !is<Address>(loan)) {
        return;
    }
    const row = frame.tree.expressions.at(loan.place);
    if (is<Payload>(row)) {
        const place = frame.expression(new Payload(row.owner, true, row.boxed));
        frame.growing = new Growing(growing.store, place);
    } else if (is<Extract>(row)) {
        const place = frame.expression(new Extract(row.value, row.tag, true, false, row.boxed));
        frame.growing = new Growing(growing.store, place);
    }
}

function mayShare(left: Location, right: Location): boolean {
    const a = left.root;
    const b = right.root;
    if (!is<BindingRef>(a) || !is<BindingRef>(b) || a.position !== b.position) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(left.path) && i < rowCount(right.path); i += 1) {
        const x = rowAt(left.path, i);
        const y = rowAt(right.path, i);
        if (is<FieldPath>(x) && is<FieldPath>(y) && x.index !== y.index) {
            return false;
        }
    }
    return true;
}

// A range that lends from the place which grows has to be copied before the place changes.
export function rangeStands(frame: Frame, page: Source, range: AppendRange<Use>): boolean {
    const growing = frame.growing;
    const source: borrow<Use> = range.source;
    if (growing === null || source.mode.owned()) {
        return true;
    }
    const row = page.body.statement(growing.store);
    if (!is<Store<Use>>(row.kind)) {
        throw new Error("The grown place needs its store");
    }
    const target: borrow<Use> = row.kind.place;
    const place: borrow<Location | null> = target.place;
    const lent: borrow<Location | null> = source.place;
    if (place === null || (lent !== null && mayShare(place, lent))) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(source.support); i += 1) {
        if (mayShare(place, rowAt(source.support, i).backing)) {
            return false;
        }
    }
    return true;
}

// Appends the parts after the leading spread. The items are saved values. The last range, or the list of the values that were
// collected first, comes after them.
export function growPlace(
    frame: mut<Frame>,
    way: uint32,
    items: IdList<Expression>,
    values: ExpressionId | null,
    spread: string,
): ExpressionId {
    const growing = frame.growing;
    if (growing === null) {
        throw new Error("The grown place needs its store");
    }
    const place = growing.place;
    let target = place;
    if (way === growsArm) {
        const whole = frame.fresh();
        const none = frame.tree.expressions.run(new IdList<Expression>());
        const empty = frame.expression(new Vector(none, false));
        let inputs = new IdList<Expression>();
        inputs.append(frame.expression(new Address(place, true, false)));
        inputs.append(empty);
        const taken = new Builtin("std::mem::replace", frame.tree.expressions.run(inputs), false);
        const content = frame.expression(taken);
        frame.statement(new Hold(whole, content));
        frame.tree.markWrite(whole);
        target = frame.tree.read(whole);
    }
    let calls = new IdList<Expression>();
    for (let i: uint32 = 0; i < items.count(); i += 1) {
        let inputs = new IdList<Expression>();
        inputs.append(items.at(i));
        calls.append(appended(frame, target, "tsonic_runtime::list::add", inputs));
    }
    if (values !== null) {
        let inputs = new IdList<Expression>();
        inputs.append(frame.expression(smallLiteral(new Type("u32", null, null, null), 0)));
        inputs.append(values);
        calls.append(appended(frame, target, spread, inputs));
    }
    if (way === growsPlace) {
        const run = frame.tree.expressions.run(calls);
        return frame.expression(new Grown(run));
    }
    for (let i: uint32 = 0; i < calls.count(); i += 1) {
        frame.statement(new Evaluate(calls.at(i)));
    }
    return target;
}

export const spreadList = "tsonic_runtime::list::spread_list";

// The runtime function that appends this range.
export function rangeCall(page: Source, range: AppendRange<Use>): string {
    if (!range.source.mode.owned()) {
        return "tsonic_runtime::list::spread_slice";
    }
    const kind = page.program.types.kind(page.body.expression(range.source.expression).type);
    return kind.same(kindArray) ? "tsonic_runtime::list::spread_array" : spreadList;
}
