import { Id } from "@base/identity/id";
import { Type, LoanOrigin, readOrigin } from "../../tree/type.js";
import { intrinsicStringSpan, intrinsicStaticOrigin } from "../../tree/intrinsic.js";
import { plainInvoke } from "../adapters/view.js";
import { convertView } from "./view.js";
import { Choice, Member, Receiver, Reference } from "../../tree/expression.js";
import { temporary } from "../../tree/binding.js";
import {
    reference,
    binary,
    integer,
    invoke0,
    invoke1,
    shown,
    invoke2,
    member,
    method0,
    negated,
    truth,
    typeValue,
    type ExpressionId,
} from "../frame/expression.js";
import { type borrow, is, type uint32, Error, type mut } from "@platform/core";
import { BindingRef } from "@core/bodies/structure";
import { Read, type ExpressionKind, type TypeTest } from "@core/bodies/expressions";
import type { Suspension, Use } from "@program/targets/control/events";
import type { Invocation } from "@program/targets/control/bodies";
import { type Frame } from "../frame/frame.js";
import { heldRead, holding } from "../frame/held.js";
import { followed } from "../slots/moved.js";
import type { Reading } from "../frame/source.js";
import { fieldChoice } from "./fields.js";
import { rowAt, rowCount } from "@platform/list";
import { kindUnion } from "@types/domains/domains";
import { dispatched, absence, onlyArm, tagged } from "../../layout/union.js";
import { loanForm, type LoanForm, loanMaybe, loanUnion, loanValue, loanWide } from "../../layout/loan.js";
import {
    runtimeArmloan,
    runtimeLoanmaybe,
    runtimeMaybeloan,
    runtimeMaybewide,
    runtimeNarrowloan,
    runtimePartsof,
    runtimeWidearm,
    runtimeWidemaybe,
} from "../../runtime/catalog.js";
import { Evaluate, Inferred } from "../../tree/statement.js";
import { absent } from "../../tree/literal.js";
import { operatorEqual, operatorIs, operatorIsNot, operatorNotEqual, operatorOr } from "../../tree/operator.js";
import { applied, applied2, runtimeCall } from "../adapters/apply.js";
import { armOut, inUnion, typedNumber, widenValue } from "./arm.js";
import type { Link } from "../frame/link.js";
import { armPlace, UnionBase } from "./unions.js";
import {
    viewPosition,
    hasArm,
    nativeChoice,
    recordChoice,
    testChoice,
    makeChoice,
    readChoice,
    makeRead,
} from "./choice.js";
import { unionInputs, lent, spanArm, loanType, valueType } from "../types/typing.js";
import type { TypeId } from "@types/rows/type-rows";

export function test(
    reading: Reading,
    frame: mut<Frame>,
    node: TypeTest<Use>,
    value: ExpressionId,
    borrowed: boolean,
): ExpressionId {
    const subject = reading.body.expression(node.value.expression);
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = subject.kind;
    let type = subject.type;
    let root: BindingRef | null = node.value.save;
    if (root === null && is<Read>(kind) && is<BindingRef>(kind.root)) {
        root = kind.root;
    }
    if (root !== null) {
        const binding = reading.body.binding(root);
        type = binding.type;
    }
    const count = rowCount(node.types);
    if (!reading.program.types.kind(type).same(kindUnion) || count === 0) {
        frame.statement(new Evaluate(value, false));
        for (let i: uint32 = 0; i < count; i += 1) {
            if (type.same(rowAt(node.types, i))) {
                return truth(frame.link.tree, true);
            }
        }
        return truth(frame.link.tree, false);
    }
    const first = rowAt(node.types, 0);
    if (onlyArm(frame.link.program, type) !== null) {
        let empty = false;
        let present = false;
        const payload = onlyArm(frame.link.program, type);
        for (let i: uint32 = 0; i < count; i += 1) {
            const arm = rowAt(node.types, i);
            if (absence(frame.link.program, arm)) {
                empty = true;
            } else if (payload !== null && payload.same(arm)) {
                present = true;
            }
        }
        if (present === empty) {
            frame.statement(new Evaluate(value, false));
            return truth(frame.link.tree, present);
        }
        const none = frame.link.tree.addExpression(absent);
        return binary(frame.link.tree, empty ? operatorIs : operatorIsNot, value, none);
    }
    const view = borrowed && fieldChoice(frame.link, type);
    const variant = nativeChoice(frame.link, type) || view || recordChoice(frame.link, type);
    let tag = variant ? value : member(frame.link.tree, value, "tag");
    if (count > 1 && !(variant && followed(frame.link.tree, tag))) {
        tag = frame.temporary(tag, variant);
    }
    const native = variant ? view : null;
    let answer = testArm(frame.link, type, tag, first, native);
    for (let i: uint32 = 1; i < count; i += 1) {
        const next = testArm(frame.link, type, tag, rowAt(node.types, i), native);
        answer = binary(frame.link.tree, operatorOr, answer, next);
    }
    return answer;
}

export function widen(
    frame: mut<Frame>,
    from: TypeId,
    result: TypeId,
    owned: boolean,
    value: ExpressionId,
): ExpressionId {
    if (frame.link.program.types.representation(from).same(frame.link.program.types.representation(result))) {
        return value;
    }
    const kind = frame.link.program.types.kind(result);
    const given = frame.link.program.types.kind(from);
    if (kind.same(kindUnion) || given.same(kindUnion) || (dispatched(kind) && given.same(kind))) {
        return typedInput(frame, from, result, owned, value);
    }
    const form = valueType(frame.link, result);
    const make = typeValue(frame.link.tree, form);
    return invoke1(frame.link.tree, make, value);
}

// Whether a union with `null` has a value. `read` tells the read of an owned union from its owner.
export function presentTest(link: mut<Link>, type: TypeId, value: ExpressionId, read: boolean): ExpressionId {
    if (onlyArm(link.program, type) !== null) {
        const none = link.tree.addExpression(absent);
        return binary(link.tree, operatorIsNot, value, none);
    }
    const view = read && fieldChoice(link, type);
    if (nativeChoice(link, type) || view || recordChoice(link, type)) {
        for (let i: uint32 = 0; i < link.program.types.memberCount(type); i += 1) {
            const arm = link.program.types.member(type, i);
            if (absence(link.program, arm)) {
                const empty = testChoice(link, type, value, arm, view);
                return negated(link.tree, empty);
            }
        }
        throw new Error("Expected a union with an absent arm");
    }
    const tag = member(link.tree, value, "tag");
    const zero = integer(link.tree, 0);
    return binary(link.tree, operatorNotEqual, tag, zero);
}

function testArm(link: mut<Link>, union: TypeId, value: ExpressionId, arm: TypeId, view: boolean | null): ExpressionId {
    if (view !== null) {
        return testChoice(link, union, value, arm, view);
    }
    const number = integer(link.tree, link.names.families.tag(link.program, union, arm));
    return binary(link.tree, operatorEqual, value, number);
}

// An empty arm has no address. Keep the type of a single evaluated loan for every other arm.
function injection(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): Id<Type> {
    const row = link.tree.expressions.at(value);
    if (loanForm(link.program, from, false).whole) {
        const fromEmpty = link.plain(intrinsicStaticOrigin);
        return lent(link, to, false, fromEmpty);
    }
    if (!is<Reference>(row)) {
        throw new Error("The origin of an injected loan needs its evaluated binding");
    }
    const fromLoan = link.plain(new LoanOrigin(row.binding, false, null));
    return lent(link, to, false, fromLoan);
}

function projection(link: mut<Link>, from: TypeId, arm: TypeId, value: ExpressionId): Id<Type> {
    if (!hasArm(link, from, arm) || loanForm(link.program, arm, false).whole) {
        return link.plain(intrinsicStaticOrigin);
    }
    const row = link.tree.expressions.at(value);
    if (!is<Reference>(row)) {
        throw new Error("A projected origin needs a bound union");
    }
    if (onlyArm(link.program, from) !== null) {
        return link.plain(new LoanOrigin(row.binding, true, null));
    }
    const position = viewPosition(link, from, arm);
    if (position === null) {
        throw new Error("A borrowed union arm needs its origin slot");
    }
    return link.plain(new LoanOrigin(row.binding, false, readOrigin(position)));
}

// All branches use the same projected arguments. Reorder them by the target declaration.
function destination(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): Id<Type> {
    const only = onlyArm(link.program, to);
    if (only !== null) {
        const origin = projection(link, from, only, value);
        return lent(link, to, false, origin);
    }
    if (!fieldChoice(link, to)) {
        return loanType(link, to, false);
    }
    const name = link.names.structs.at(to).readName;
    if (name === null) {
        throw new Error("No companion for a union view");
    }
    const binding = link.companion(to, name);
    let inputs = unionInputs(link, to, null);
    const representative = link.names.families.groups.layout(to);
    let any = false;
    for (let i: uint32 = 0; i < link.program.types.memberCount(representative); i += 1) {
        const payload = link.program.types.member(representative, i);
        const arm = representative.same(to) ? payload : link.names.families.source.arm(to, payload);
        if (arm === null) {
            throw new Error("A union conversion lost its shared arm");
        }
        if (viewPosition(link, to, arm) !== null) {
            const origin = projection(link, from, arm, value);
            inputs.append(origin);
            any = true;
        }
    }
    if (!any) {
        inputs.append(link.plain(intrinsicStaticOrigin));
    }
    const run = link.tree.types.run(inputs);
    return link.tree.types.add(new Type(binding, run));
}

function widenLoan(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    if (fieldChoice(link, to)) {
        const form = injection(link, from, to, value);
        return makeRead(link, to, form, from, value);
    }
    const wanted = loanForm(link.program, to, false);
    const given = loanForm(link.program, from, false);
    if (wanted.same(loanValue)) {
        if (given.same(loanValue)) {
            return widenValue(link, from, to, value);
        }
        // A test can leave only scalar arms or a callable beside null. The source is still a loan.
        if (onlyArm(link.program, to) !== null) {
            return betweenLoans(link, given, to, loanMaybe, value);
        }
        const loan = given.same(loanWide) ? runtimeCall(link, runtimeNarrowloan, value) : value;
        const parts = runtimeCall(link, runtimePartsof, loan);
        return inUnion(link, to, parts);
    }
    if (absence(link.program, from)) {
        if (wanted.same(loanMaybe)) {
            const empty = injection(link, from, to, value);
            const make = typeValue(link.tree, empty);
            return invoke0(link.tree, make);
        }
        return noLoan(link, to, wanted);
    }
    if (tagged(link.program, from)) {
        // A union of numbers is stored, and its loan is a copy.
        const lent = given.same(loanValue) ? method0(link.tree, value, "lent") : value;
        const form = given.same(loanValue) ? loanUnion : given;
        return betweenLoans(link, form, to, wanted, lent);
    }
    const only = onlyArm(link.program, from);
    if (wanted.same(loanMaybe)) {
        // Mojo makes one conversion by itself: from the loan of the arm, or from its origin, and not both.
        if (only !== null) {
            return value;
        }
        const type = injection(link, from, to, value);
        const callee = typeValue(link.tree, type);
        return invoke1(link.tree, callee, value);
    }
    const wide = wanted.same(loanWide);
    const arm = only ?? from;
    const type = loanType(link, arm, false);
    const tag = typedNumber(link, to, arm);
    if (only !== null) {
        return applied2(link, wide ? runtimeMaybewide : runtimeMaybeloan, type, value, tag);
    }
    return applied2(link, wide ? runtimeWidearm : runtimeArmloan, type, value, tag);
}

function betweenLoans(
    link: mut<Link>,
    given: LoanForm,
    to: TypeId,
    wanted: LoanForm,
    value: ExpressionId,
): ExpressionId {
    if (wanted.same(loanMaybe)) {
        const arm = onlyArm(link.program, to);
        if (arm === null) {
            throw new Error("Expected a union with one arm");
        }
        const type = loanType(link, arm, false);
        return applied(link, given.same(loanWide) ? runtimeWidemaybe : runtimeLoanmaybe, type, value);
    }
    if (given.same(wanted)) {
        return value;
    }
    if (given.same(loanWide)) {
        return runtimeCall(link, runtimeNarrowloan, value);
    }
    const type = loanType(link, to, false);
    const callee = typeValue(link.tree, type);
    return invoke1(link.tree, callee, value);
}

// A conversion carries just the common, active alternative. Both an Optional
// and a native Variant must be tested before reading their payload.
function eachArm(link: mut<Link>, from: TypeId, through: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    const view = fieldChoice(link, from);
    const optional = onlyArm(link.program, from) !== null;
    const narrow = onlyArm(link.program, to) !== null;
    const target = destination(link, from, to, value);
    let result: ExpressionId | null = null;
    for (let i = link.program.types.memberCount(from); i > 0; i -= 1) {
        const arm = link.program.types.member(from, i - 1);
        if (!hasArm(link, to, arm) || (!from.same(through) && !hasArm(link, through, arm))) {
            continue;
        }
        const empty = absence(link.program, arm);
        let item: ExpressionId;
        if (empty) {
            item = link.tree.addExpression(absent);
        } else {
            item = optional ? shown(link.tree, value, "value") : readChoice(link, from, value, arm, view);
        }
        let one: ExpressionId;
        if (narrow) {
            const make = typeValue(link.tree, target);
            one = empty ? invoke0(link.tree, make) : invoke1(link.tree, make, item);
        } else {
            one = fieldChoice(link, to) ? makeRead(link, to, target, arm, item) : makeChoice(link, to, arm, item);
        }
        if (result === null) {
            result = one;
        } else {
            let answer: ExpressionId;
            if (optional) {
                const none = link.tree.addExpression(absent);
                answer = binary(link.tree, empty ? operatorIs : operatorIsNot, value, none);
            } else {
                answer = testChoice(link, from, value, arm, view);
            }
            result = link.tree.addExpression(new Choice(answer, one, result));
        }
    }
    if (result === null) {
        throw new Error("Two unions without a common arm");
    }
    return result;
}

function noLoan(link: mut<Link>, to: TypeId, wanted: LoanForm): ExpressionId {
    const type = loanType(link, to, false);
    const callee = typeValue(link.tree, type);
    const zero = integer(link.tree, 0);
    return wanted.same(loanWide) ? invoke1(link.tree, callee, zero) : invoke2(link.tree, callee, zero, zero);
}

// The one conversion of a value to the type of its place. A lent source has the form of its loan.
export function typedInput(
    frame: mut<Frame>,
    source: TypeId,
    target: TypeId,
    owned: boolean,
    value: ExpressionId,
): ExpressionId {
    if (source.same(target)) {
        return value;
    }
    const kind = frame.link.program.types.kind(target);
    if (!kind.same(kindUnion)) {
        const given = frame.link.program.types.kind(source);
        if (dispatched(kind) && given.same(kind)) {
            return convertView(frame, source, target, value);
        }
        if (!given.same(kindUnion)) {
            return value;
        }
        if (owned) {
            return armOut(frame.link, source, target, value);
        }
        const once = followed(frame.link.tree, value) ? value : frame.temporary(value, false);
        return armPlace(frame.link, new UnionBase(source, once, true), target);
    }
    if (owned) {
        return widenValue(frame.link, source, target, value);
    }
    const view = fieldChoice(frame.link, source);
    const into = fieldChoice(frame.link, target);
    if (
        (view && (into || nativeChoice(frame.link, target) || onlyArm(frame.link.program, target) !== null)) ||
        (into && (nativeChoice(frame.link, source) || onlyArm(frame.link.program, source) !== null))
    ) {
        return convertRead(frame, source, source, target, value);
    }
    let arm = value;
    if (spanArm(frame.link, source)) {
        const name = frame.link.tree.bindings.add(temporary("text", 1));
        const span = frame.link.tree.form(value).textSpan ? value : plainInvoke(frame.link, intrinsicStringSpan, value);
        frame.statement(new Inferred(name, span, false));
        frame.link.tree.markText(name, true);
        arm = reference(frame.link.tree, name);
    } else if (!loanForm(frame.link.program, source, false).whole) {
        arm = holding(frame.link, value, heldRead);
        const pointer = frame.link.tree.expressions.at(arm);
        if (
            into ||
            onlyArm(frame.link.program, target) !== null ||
            (is<Member>(pointer) && is<Receiver>(frame.link.tree.expressions.at(pointer.value)))
        ) {
            const name = frame.link.tree.bindings.add(temporary("loan", 1));
            frame.statement(new Inferred(name, arm, false));
            arm = reference(frame.link.tree, name);
        }
    }
    return widenLoan(frame.link, source, target, arm);
}

export function convertRead(
    frame: mut<Frame>,
    source: TypeId,
    through: TypeId,
    target: TypeId,
    value: ExpressionId,
): ExpressionId {
    if (source.same(target)) {
        return value;
    }
    let input = value;
    if (!is<Reference>(frame.link.tree.expressions.at(value))) {
        const name = frame.link.tree.bindings.add(temporary("loan", 1));
        frame.statement(new Inferred(name, value, false));
        input = reference(frame.link.tree, name);
    }
    return eachArm(frame.link, source, through, target, input);
}
