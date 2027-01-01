import {
    AppendRange,
    Cast,
    Coalesce,
    Conditional,
    type Construct,
    type Interpolate,
    type ExpressionKind,
    Read,
} from "@core/bodies/expressions";
import { Store } from "@core/bodies/statements";
import type { Location, Use, Suspension } from "@program/targets/control/events";
import { kindArray, kindChar, type Kind, floating, numeric } from "@types/domains/domains";
import { BindingRef, type ExpressionRef, type StatementRef } from "@core/bodies/structure";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { IdList } from "@base/identity/list";
import {
    Address,
    Builtin,
    type Expression,
    Grown,
    Vector,
    Extract,
    Payload,
    Cloned,
    TextValue,
    Variable,
} from "../../tree/expression.js";
import { Literal, smallLiteral } from "../../tree/literal.js";
import { Evaluate, Hold } from "../../tree/statement.js";
import { type ExpressionId, type Frame, Growing } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { Type } from "../../tree/type.js";
import { onlyInstalls } from "../cleanup/input.js";
import { Invocation } from "@program/targets/control/bodies";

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

// The form for a value whose proof names this store.
function formOf(frame: Frame, page: Source, store: StatementRef | null, id: ExpressionRef): uint32 {
    const growing = frame.growing;
    if (growing === null || store === null || store.position !== growing.store.position) {
        return growsNot;
    }
    const row = page.body.statement(store);
    if (!is<Store<Use>>(row.kind)) {
        throw new Error("The grown place needs its store");
    }
    const target: borrow<Use> = row.kind.place;
    const place: borrow<Location | null> = page.body.place(target);
    const root = place === null ? null : place.root;
    if (is<BindingRef>(root) && frame.tree.bindings.at(frame.name(root)).manual) {
        return growsNot;
    }
    const way = resultOf(page, row.kind.value.expression, id);
    const replacement = outcomesAt(page.body, eventAt(page.body, row.kind.replace), frame.context).replacement;
    const same = page.body.expression(target.expression).type.same(page.body.expression(id).type);
    return way === growsPlace && (!same || (replacement !== null && !onlyInstalls(page, replacement))) ? growsArm : way;
}

// Whether this list may extend the place of the current store. Shared names that store at the leading spread.
export function growsAt(frame: Frame, page: Source, id: ExpressionRef, node: Construct<Use>): uint32 {
    if (rowCount(node.parts) === 0) {
        return growsNot;
    }
    const first = rowAt(node.parts, 0);
    return is<AppendRange<Use>>(first) ? formOf(frame, page, eventAt(page.body, first.install).giveTo, id) : growsNot;
}

// The compound store reads the old text before the other parts. It needs no copy if its text extends the place.
export function growsOld(frame: Frame, page: Source, node: Store<Use>): uint32 {
    const previous = node.previous;
    return previous === null
        ? growsNot
        : formOf(frame, page, eventAt(page.body, previous.old).giveTo, node.value.expression);
}

// Whether this text may extend the place of the current store. Shared names that store where the first part is copied.
export function growsText(frame: Frame, page: Source, id: ExpressionRef, node: Interpolate<Use>): uint32 {
    const growing = frame.growing;
    if (growing === null || rowCount(node.parts) === 0) {
        return growsNot;
    }
    const first: borrow<Use> = rowAt(node.parts, 0);
    const direct = formOf(frame, page, eventAt(page.body, first.observe).giveTo, id);
    if (direct !== growsNot) {
        return direct;
    }
    const row = page.body.statement(growing.store);
    const read: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(first.expression).kind;
    if (!is<Store<Use>>(row.kind) || !is<Read>(read) || !is<BindingRef>(read.root)) {
        return growsNot;
    }
    const previous = row.kind.previous;
    return previous !== null && previous.saved.position === read.root.position
        ? growsOld(frame, page, row.kind)
        : growsNot;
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

// The first part tells which content grows. Where the place holds a union, that content is one arm of it.
export function growFrom(frame: mut<Frame>, value: ExpressionId): void {
    const growing = frame.growing;
    if (growing === null) {
        return;
    }
    const loan = frame.tree.expressionAt(value);
    const row = is<Address>(loan) ? frame.tree.expressionAt(loan.place) : loan;
    if (is<Payload>(row)) {
        const place = frame.expression(new Payload(row.owner, true, row.boxed, row.word));
        frame.growing = new Growing(growing.store, place);
    } else if (is<Extract>(row)) {
        const place = frame.expression(new Extract(row.value, row.tag, true, false, row.boxed));
        frame.growing = new Growing(growing.store, place);
    }
}

// The content that receives the parts: the place itself, or what an arm takes out of it. All parts are evaluated by now.
function growTarget(frame: mut<Frame>, way: uint32, empty: ExpressionId): ExpressionId {
    const growing = frame.growing;
    if (growing === null) {
        throw new Error("The grown place needs its store");
    }
    if (way !== growsArm) {
        return growing.place;
    }
    let inputs = new IdList<Expression>();
    inputs.append(frame.expression(new Address(growing.place, true, false)));
    inputs.append(empty);
    const taken = new Builtin("std::mem::replace", frame.tree.expressions.run(inputs), false);
    const content = frame.expression(taken);
    const whole = frame.fresh();
    frame.statement(new Hold(whole, content));
    frame.tree.markWrite(whole);
    return frame.tree.read(whole);
}

// The store writes the calls of a grown place. An arm writes them itself and delivers its content.
function grown(frame: mut<Frame>, way: uint32, target: ExpressionId, calls: IdList<Expression>): ExpressionId {
    if (way === growsPlace) {
        const run = frame.tree.expressions.run(calls);
        return frame.expression(new Grown(run));
    }
    for (let i: uint32 = 0; i < calls.count(); i += 1) {
        frame.statement(new Evaluate(calls.at(i)));
    }
    return target;
}

// Appends the parts after the leading spread. The items are saved values. The last range, or the list of the values that were
// collected first, comes after them.
export function growList(
    frame: mut<Frame>,
    way: uint32,
    items: IdList<Expression>,
    values: ExpressionId | null,
    spread: string,
): ExpressionId {
    const none = frame.tree.expressions.run(new IdList<Expression>());
    const empty = frame.expression(new Vector(none, false));
    const target = growTarget(frame, way, empty);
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
    return grown(frame, way, target, calls);
}

// One evaluated part of a text, as a loan of a text or as a value that prints itself.
export function textPart(frame: mut<Frame>, value: ExpressionId, text: boolean, final: boolean): ExpressionId {
    const row = frame.tree.expressionAt(value);
    if (is<TextValue>(row)) {
        return frame.expression(new TextValue(row.text, false));
    }
    if (text && frame.tree.isReference(value)) {
        return value;
    }
    if (is<Cloned>(row) && text && final) {
        return frame.expression(new Address(row.value, false, false));
    }
    if (is<Literal>(row)) {
        return value;
    }
    let read = value;
    if (!is<Variable>(row)) {
        const saved = frame.fresh();
        frame.statement(new Hold(saved, value));
        read = frame.tree.read(saved);
    }
    return text ? frame.expression(new Address(read, false, false)) : read;
}

export function growText(
    frame: mut<Frame>,
    page: Source,
    node: Interpolate<Use>,
    way: uint32,
    parts: IdList<Expression>,
): ExpressionId {
    const empty = frame.expression(new TextValue("", true));
    const target = growTarget(frame, way, empty);
    let calls = new IdList<Expression>();
    for (let i: uint32 = 0; i < parts.count(); i += 1) {
        const part = parts.at(i);
        const input = rowAt(node.parts, i + 1);
        const kind = page.program.types.storageKind(page.body.expression(input.expression).type);
        const text = frame.tree.isReference(part) || is<Address | TextValue>(frame.tree.expressionAt(part));
        let inputs = new IdList<Expression>();
        inputs.append(part);
        calls.append(
            appended(
                frame,
                target,
                kind.same(kindChar) ? "String::push" : text ? "String::push_str" : "tsonic_runtime::words::append",
                inputs,
            ),
        );
    }
    return grown(frame, way, target, calls);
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

// The text of a floating number follows the language. Every other part prints itself. A join only reads
// its parts, so a part that is lent needs no copy.
export function shownPart(frame: mut<Frame>, kind: Kind, value: ExpressionId, lent: boolean): ExpressionId {
    const copied = frame.tree.expressionAt(value);
    if (lent && is<Cloned>(copied)) {
        return frame.expression(new Address(copied.value, false, false));
    }
    const domain = numeric(kind);
    if (domain === null || !floating(domain)) {
        return value;
    }
    let inputs = new IdList<Expression>();
    inputs.append(value);
    const args = frame.tree.expressions.run(inputs);
    return frame.expression(new Builtin("tsonic_runtime::number_text::show", args, false));
}
