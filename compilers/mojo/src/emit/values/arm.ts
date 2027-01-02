import { kindString } from "@types/domains/domains";
import { plainType } from "../../layout/shape.js";
import {
    intrinsicOptional,
    intrinsicStaticOrigin,
    intrinsicString,
    intrinsicStringSpan,
} from "../../tree/intrinsic.js";
import { operatorIsNot } from "../../tree/operator.js";
import { plainInvoke } from "../adapters/view.js";
import { followed } from "../slots/moved.js";
import { Error, is, type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { type LoanForm, loanForm, loanPointer, loanMaybe, loanUnion, loanWide } from "../../layout/loan.js";
import { absence, dispatched, onlyArm, tagged } from "../../layout/union.js";
import {
    runtimeLendmaybe,
    runtimeLendmaybebox,
    runtimeArmof,
    runtimeCopymaybe,
    runtimeMaybearm,
    runtimeNoarm,
    runtimeOptionalof,
    runtimeTakearm,
    runtimeTakeOption,
} from "../../runtime/catalog.js";
import { Evaluate } from "../../tree/statement.js";
import { Choice } from "../../tree/expression.js";
import { absent, AbsentLiteral } from "../../tree/literal.js";
import { applied, applied2, runtimeCall, hasStorage } from "../adapters/apply.js";
import {
    binary,
    shown,
    type ExpressionId,
    integer,
    invoke0,
    invoke1,
    method0,
    reference,
    typeValue,
    take,
} from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { fieldChoice, insertField, takeName } from "./fields.js";
import { makeChoice, nativeChoice, presentChoice, readChoice, recordChoice } from "./choice.js";
import { exactOrigins, lent, spanArm, armType, valueType } from "../types/typing.js";

// Union_a1b2c3d4(parts)
export function inUnion(link: mut<Link>, union: TypeId, parts: ExpressionId): ExpressionId {
    if (fieldChoice(link, union)) {
        return method0(link.tree, parts, "copied");
    }
    const type = valueType(link, union);
    const callee = typeValue(link.tree, type);
    return invoke1(link.tree, callee, parts);
}

// Borrowing needs storage. Testing and projecting a text option also needs one evaluation.
function stableOption(
    frame: mut<Frame>,
    type: TypeId,
    form: LoanForm,
    value: ExpressionId,
    read: boolean,
): ExpressionId {
    if (
        form.same(loanMaybe) &&
        !followed(frame.link.tree, value) &&
        !is<AbsentLiteral>(frame.link.tree.expressions.at(value))
    ) {
        if (read && !hasStorage(frame.link, value)) {
            return frame.temporary(value, false);
        }
        const arm = onlyArm(frame.link.program, type);
        if (arm !== null && spanArm(frame.link, arm)) {
            return frame.temporary(value, read);
        }
    }
    return value;
}

function textOption(link: mut<Link>, type: TypeId, value: ExpressionId, read: boolean): ExpressionId {
    const none = link.tree.addExpression(absent);
    const there = binary(link.tree, operatorIsNot, value, none);
    const inside = shown(link.tree, value, "value");
    const text = plainInvoke(link, read ? intrinsicStringSpan : intrinsicString, inside);
    const target = read ? link.plain(intrinsicOptional) : valueType(link, type);
    const callee = typeValue(link.tree, target);
    const some = invoke1(link.tree, callee, text);
    return link.tree.addExpression(new Choice(there, some, none));
}

export function copyValue(link: mut<Link>, type: TypeId, value: ExpressionId): ExpressionId {
    if (plainType(link.program, type)) {
        return link.tree.passes(value) ? take(link.tree, value) : value;
    }
    const native = link.tree.form(value);
    if ((native.staticText || native.textSpan) && link.program.types.storageKind(type).same(kindString)) {
        return plainInvoke(link, intrinsicString, value);
    }
    return method0(link.tree, value, "copy");
}

// A loan containing the arm itself needs no conversion. Other loans must supply the stored payload.
export function copyLoan(frame: mut<Frame>, type: TypeId, form: LoanForm, value: ExpressionId): ExpressionId {
    const saved = stableOption(frame, type, form, value, false);
    return copiedArm(frame.link, type, form, saved);
}
export function copiedArm(link: mut<Link>, type: TypeId, form: LoanForm, value: ExpressionId): ExpressionId {
    if (form.same(loanMaybe)) {
        if (is<AbsentLiteral>(link.tree.expressions.at(value))) {
            const empty = valueType(link, type);
            const constructor = typeValue(link.tree, empty);
            return invoke0(link.tree, constructor);
        }
        const arm = onlyArm(link.program, type);
        if (arm !== null && spanArm(link, arm)) {
            return textOption(link, type, value, false);
        }
        return runtimeCall(link, runtimeCopymaybe, value);
    }
    if (form.same(loanUnion) || form.same(loanWide)) {
        return inUnion(link, type, value);
    }
    return value;
}

export function noArm(link: mut<Link>): ExpressionId {
    const binding = link.runtime(runtimeNoarm);
    const callee = reference(link.tree, binding);
    return invoke0(link.tree, callee);
}

export function typedNumber(link: mut<Link>, union: TypeId, arm: TypeId): ExpressionId {
    return integer(link.tree, link.names.families.tag(link.program, union, arm));
}

// The value of an arm out of its union, which is gone afterwards.
export function armOut(link: mut<Link>, union: TypeId, arm: TypeId, value: ExpressionId): ExpressionId {
    if (fieldChoice(link, union)) {
        const taking = takeName(link, union, arm);
        return method0(link.tree, value, taking);
    }
    if (nativeChoice(link, union)) {
        return readChoice(link, union, value, arm, false);
    }
    let inside = value;
    if (onlyArm(link.program, union) !== null) {
        inside = runtimeCall(link, runtimeTakeOption, value);
    } else {
        const parts = method0(link.tree, value, "open");
        const type = armType(link, arm);
        inside = applied(link, runtimeTakearm, type, parts);
    }
    return link.layout.boxes.has(arm) ? method0(link.tree, inside, "take") : inside;
}

// An owned value of one arm, or of another union, as a value of the union.
export function widenValue(
    link: mut<Link>,
    from: TypeId,
    to: TypeId,
    value: ExpressionId,
    declared: TypeId | null,
): ExpressionId {
    if (fieldChoice(link, to)) {
        if (fieldChoice(link, from) || nativeChoice(link, from) || onlyArm(link.program, from) !== null) {
            return presentChoice(link, from, to, value);
        }
        return recordChoice(link, to)
            ? makeChoice(link, to, from, value)
            : insertField(link, to, from, value, declared);
    }
    if (nativeChoice(link, to)) {
        if (fieldChoice(link, from) || nativeChoice(link, from) || onlyArm(link.program, from) !== null) {
            return presentChoice(link, from, to, value);
        }
        return makeChoice(link, to, from, value);
    }
    const narrow = onlyArm(link.program, to);
    if (absence(link.program, from)) {
        if (narrow !== null) {
            return value;
        }
        const none = noArm(link);
        return inUnion(link, to, none);
    }
    if (narrow !== null && (fieldChoice(link, from) || nativeChoice(link, from))) {
        return presentChoice(link, from, to, value);
    }
    if (tagged(link.program, from)) {
        const parts = method0(link.tree, value, "open");
        if (narrow === null) {
            return inUnion(link, to, parts);
        }
        const type = armType(link, narrow);
        const tag = typedNumber(link, from, narrow);
        return applied2(link, runtimeOptionalof, type, parts, tag);
    }
    const only = onlyArm(link.program, from);
    if (only !== null) {
        if (narrow !== null) {
            throw new Error("Expected a tagged union when widening an optional value");
        }
        const type = armType(link, only);
        const tag = typedNumber(link, to, only);
        const parts = applied2(link, runtimeMaybearm, type, value, tag);
        return inUnion(link, to, parts);
    }
    const type = armType(link, from);
    let inside = value;
    if (link.layout.boxes.has(from)) {
        const callee = typeValue(link.tree, type);
        inside = invoke1(link.tree, callee, value);
    }
    if (narrow !== null) {
        // Mojo makes one conversion from a literal and not two.
        const seen = dispatched(link.program.types.kind(from));
        if (!link.tree.form(inside).contextual && exactOrigins(link, type)) {
            // The arm keeps its own origins. Only the whole optional gets those of its variable.
            return plainInvoke(link, intrinsicOptional, inside);
        }
        if (!link.tree.form(inside).contextual && !seen && !spanArm(link, from)) {
            return inside;
        }
        const union = valueType(link, to);
        const callee = typeValue(link.tree, union);
        return invoke1(link.tree, callee, inside);
    }
    const tag = typedNumber(link, to, from);
    const parts = applied2(link, runtimeArmof, type, inside, tag);
    return inUnion(link, to, parts);
}

// A value as the union with `null` that has it.
export function someValue(link: mut<Link>, from: TypeId, to: TypeId, value: ExpressionId): ExpressionId {
    const given = from.same(to) ? value : widenValue(link, from, to, value, null);
    return onlyArm(link.program, to) !== null && !from.same(to) && !spanArm(link, from)
        ? inUnion(link, to, given)
        : given;
}

// `null` as this union.
export function missingValue(link: mut<Link>, to: TypeId): ExpressionId {
    if (nativeChoice(link, to) || fieldChoice(link, to)) {
        for (let i: uint32 = 0; i < link.program.types.memberCount(to); i += 1) {
            const arm = link.program.types.member(to, i);
            if (absence(link.program, arm)) {
                const empty = link.tree.addExpression(absent);
                return widenValue(link, arm, to, empty, null);
            }
        }
        throw new Error("Missing absence in a nullable union");
    }
    const none = onlyArm(link.program, to) !== null ? link.tree.addExpression(absent) : noArm(link);
    return inUnion(link, to, none);
}

// The value of a union with `null`, or absence: Optional[T](value) if there else Optional[T](None).
export function maybeValue(
    frame: mut<Frame>,
    from: TypeId,
    to: TypeId,
    there: ExpressionId,
    value: ExpressionId,
): ExpressionId {
    if (absence(frame.link.program, to)) {
        frame.statement(new Evaluate(there, false));
        return frame.link.tree.addExpression(absent);
    }
    const given = someValue(frame.link, from, to, value);
    const missing = missingValue(frame.link, to);
    return frame.link.tree.addExpression(new Choice(there, given, missing));
}

export function readLoan(frame: mut<Frame>, type: TypeId, form: LoanForm, value: ExpressionId): ExpressionId {
    const saved = stableOption(frame, type, form, value, true);
    return lentValue(frame.link, type, form, saved);
}
export function lentValue(link: mut<Link>, type: TypeId, form: LoanForm, value: ExpressionId): ExpressionId {
    if (form.same(loanMaybe)) {
        if (is<AbsentLiteral>(link.tree.expressions.at(value))) {
            const origin = link.plain(intrinsicStaticOrigin);
            const empty = lent(link, type, false, origin);
            const constructor = typeValue(link.tree, empty);
            return invoke0(link.tree, constructor);
        }
        const arm = onlyArm(link.program, type);
        if (arm !== null && spanArm(link, arm)) {
            return textOption(link, type, value, true);
        }
        if (arm === null || !loanForm(link.program, arm, false).same(loanPointer)) {
            throw new Error("Expected an arm whose loan is a pointer");
        }
        const boxed = link.layout.boxes.has(arm);
        return runtimeCall(link, boxed ? runtimeLendmaybebox : runtimeLendmaybe, value);
    }
    if (form.same(loanUnion) || form.same(loanWide)) {
        return method0(link.tree, value, "lent");
    }
    return value;
}
