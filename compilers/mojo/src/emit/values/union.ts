import type { Conversion } from "@core/bodies/verified";
import type { Widen } from "@core/operations/build";
import type { Test } from "@core/operations/compute";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { kindUnion } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { loanForm, type LoanForm, loanMaybe, loanUnion, loanValue, loanWide } from "../../layout/loan.js";
import { absence, armTag, onlyArm, tagged } from "../../layout/union.js";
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
import { intrinsicUInt32 } from "../../tree/intrinsic.js";
import { Choice, Reference } from "../../tree/expression.js";
import { Evaluate } from "../../tree/statement.js";
import { absent } from "../../tree/literal.js";
import { operatorEqual, operatorIs, operatorIsNot, operatorOr } from "../../tree/operator.js";
import { applied, applied2, runtimeCall } from "../adapters/apply.js";
import { armOut, inUnion, typedNumber, widenValue } from "./arm.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke1,
    invoke2,
    member,
    method0,
    take,
    truth,
    typeValue,
} from "../frame/expression.js";
import { type Frame, Result } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { give, stored } from "../slots/operand.js";
import { arm, lentSpot, placeSpot, Spot } from "./place.js";
import type { Source } from "../frame/source.js";
import { fieldChoice, insertField, readField } from "./fields.js";
import { nativeChoice, recordChoice, testChoice } from "./choice.js";
import { loanType, valueType } from "../types/typing.js";
import type { Variables } from "../slots/variable.js";

// x is not None, or x is None if absence is the arm.
function presence(link: mut<Link>, union: ExpressionId, arm: TypeId): ExpressionId {
    const none = link.tree.expressions.add(absent);
    return binary(link.tree, absence(link.program, arm) ? operatorIs : operatorIsNot, union, none);
}

function testArm(link: mut<Link>, variant: TypeId | null, value: ExpressionId, arm: TypeId): ExpressionId {
    if (variant !== null) {
        return testChoice(link, variant, value, arm);
    }
    const number = integer(link.tree, armTag(link.program, arm));
    return binary(link.tree, operatorEqual, value, number);
}

export function test(frame: mut<Frame>, source: Source, variables: Variables, operation: Test): void {
    const spot = placeSpot(frame, source, operation.place);
    // A known answer can still have a nested operand that must run now.
    if (operation.arms.count === 0 || operation.arms.count === source.program.types.memberCount(spot.type)) {
        if (!frame.late) {
            frame.statement(new Evaluate(spot.value, false));
        }
        const known = truth(frame.link.tree, operation.arms.count !== 0);
        return give(frame, source, variables, operation.result, new Result(known, true));
    }
    if (onlyArm(source.program, spot.type) !== null) {
        const arm = source.code.body.at(operation.arms, 0);
        const value = presence(frame.link, spot.value, arm);
        return give(frame, source, variables, operation.result, new Result(value, false));
    }
    const variant =
        nativeChoice(frame.link, spot.type) || (!spot.content.read() && recordChoice(frame.link, spot.type));
    let tag = variant ? spot.value : member(frame.link.tree, spot.value, "tag");
    if (operation.arms.count > 1 && !is<Reference>(frame.link.tree.expressions.at(tag))) {
        const type = variant ? valueType(frame.link, spot.type) : frame.link.plain(intrinsicUInt32);
        tag = frame.keep(tag, type);
    }
    let result = testArm(frame.link, variant ? spot.type : null, tag, source.code.body.at(operation.arms, 0));
    for (let position: uint32 = 1; position < operation.arms.count; position += 1) {
        const one = testArm(frame.link, variant ? spot.type : null, tag, source.code.body.at(operation.arms, position));
        result = binary(frame.link.tree, operatorOr, result, one);
    }
    give(frame, source, variables, operation.result, new Result(result, false));
}

// The form of the loan of a union that is wanted, from the loan of one arm or of another union.
function widenLoan(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    if (fieldChoice(link, to)) {
        return insertField(link, to, true, from, value);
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
        return wanted.same(loanMaybe) ? value : noLoan(link, to, wanted);
    }
    if (tagged(link.program, from)) {
        // A union of numbers is stored, and its loan is a copy.
        const lent = given.same(loanValue) ? method0(link.tree, value, "lent") : value;
        const form = given.same(loanValue) ? loanUnion : given;
        return betweenLoans(link, form, to, wanted, lent);
    }
    const only = onlyArm(link.program, from);
    if (wanted.same(loanMaybe)) {
        return value;
    }
    const wide = wanted.same(loanWide);
    const arm = only ?? from;
    const type = loanType(link, arm, false);
    const tag = typedNumber(link, arm);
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

function noLoan(link: mut<Link>, to: TypeId, wanted: LoanForm): ExpressionId {
    const type = loanType(link, to, false);
    const callee = typeValue(link.tree, type);
    const zero = integer(link.tree, 0);
    return wanted.same(loanWide) ? invoke1(link.tree, callee, zero) : invoke2(link.tree, callee, zero, zero);
}

function selected(link: mut<Link>, row: Conversion, value: ExpressionId, type: TypeId): ExpressionId {
    if (nativeChoice(link, row.from) || (!row.access.read() && recordChoice(link, row.from))) {
        return testChoice(link, row.from, value, type);
    }
    if (!tagged(link.program, row.from)) {
        return presence(link, value, type);
    }
    const tag = member(link.tree, value, "tag");
    return testArm(link, null, tag, type);
}

// Open a consumed source only in the selected branch. Pass through the actual loan otherwise.
function alternative(link: mut<Link>, row: Conversion, value: ExpressionId, type: TypeId): ExpressionId {
    let item = value;
    const consumesEmpty =
        row.access.owned() && fieldChoice(link, row.from) && link.layout.releasing.requiresPlan(row.from);
    if (absence(link.program, type) && !consumesEmpty) {
        item = link.tree.expressions.add(absent);
    } else if (
        row.access.owned() &&
        !nativeChoice(link, row.from) &&
        (tagged(link.program, row.from) || fieldChoice(link, row.to))
    ) {
        const moved = take(link.tree, value);
        item = armOut(link, row.from, type, moved);
    } else {
        const part = arm(link, new Spot(value, row.from, row.access), type);
        item = part.value;
        if (!row.access.owned() && (fieldChoice(link, row.from) || fieldChoice(link, row.to))) {
            item = readField(link, type, item);
        }
    }
    if (!row.access.owned() && fieldChoice(link, row.from) && onlyArm(link.program, row.to) !== null) {
        const form = loanType(link, row.to, false);
        const constructor = typeValue(link.tree, form);
        return invoke1(link.tree, constructor, item);
    }
    if (!row.access.owned() && !nativeChoice(link, row.to) && tagged(link.program, row.to)) {
        return widenLoan(link, type, row.to, item);
    }
    const given = widenValue(link, type, row.to, item);
    return onlyArm(link.program, row.to) === null ? given : inUnion(link, row.to, given);
}

function rebuild(frame: mut<Frame>, source: Source, row: Conversion, given: ExpressionId): ExpressionId {
    const type = row.access.owned() ? valueType(frame.link, row.from) : loanType(frame.link, row.from, false);
    const value = is<Reference>(frame.link.tree.expressions.at(given)) ? given : frame.keep(given, type);
    const last = source.code.at(row.possible, row.possible.count - 1);
    let result = alternative(frame.link, row, value, last);
    for (let i = row.possible.count - 1; i > 0; i -= 1) {
        const arm = source.code.at(row.possible, i - 1);
        const test = selected(frame.link, row, value, arm);
        const one = alternative(frame.link, row, value, arm);
        result = frame.link.tree.expressions.add(new Choice(test, one, result));
    }
    return result;
}

export function widen(frame: mut<Frame>, source: Source, variables: Variables, operation: Widen): void {
    const row = source.code.conversion(frame.current);
    // What gave a `null` ran before, and the union only says that there is nothing.
    const empty = row.absent && row.possible.count === 1;
    const given = empty
        ? frame.link.tree.expressions.add(absent)
        : stored(frame, source, operation.value, row.from, row.access);
    const payload = row.payload;
    let value = given;
    if (!row.from.same(row.to)) {
        if (payload !== null && payload.same(row.to)) {
            // Substitution or a test left one non-null alternative in storage.
            if (row.access.owned()) {
                value = armOut(frame.link, row.from, payload, given);
            } else {
                const part = arm(frame.link, new Spot(given, row.from, row.access), payload);
                value = lentSpot(frame.link, part, row.access);
            }
        } else if (empty && (nativeChoice(frame.link, row.to) || fieldChoice(frame.link, row.to))) {
            const absentArm = source.code.at(row.possible, 0);
            value =
                !row.access.owned() && fieldChoice(frame.link, row.to)
                    ? insertField(frame.link, row.to, true, absentArm, given)
                    : widenValue(frame.link, absentArm, row.to, given);
        } else if (
            nativeChoice(frame.link, row.from) &&
            nativeChoice(frame.link, row.to) &&
            row.possible.count === source.program.types.memberCount(row.from)
        ) {
            value = widenValue(frame.link, row.from, row.to, given);
        } else if (
            !empty &&
            source.program.types.kind(row.from).same(kindUnion) &&
            (nativeChoice(frame.link, row.from) ||
                nativeChoice(frame.link, row.to) ||
                fieldChoice(frame.link, row.from) ||
                fieldChoice(frame.link, row.to))
        ) {
            value = rebuild(frame, source, row, given);
        } else {
            value = row.access.owned()
                ? widenValue(frame.link, row.from, row.to, given)
                : widenLoan(frame.link, row.from, row.to, given);
        }
    }
    give(frame, source, variables, operation.result, new Result(value, false));
}
