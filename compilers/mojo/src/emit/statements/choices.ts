import type { Point } from "@core/bodies/structure";
import type { Arm, Choose } from "@core/bodies/statements";
import { AbsentConstant, type ConstantId, ScalarConstant, TextConstant } from "@core/storage/constant";
import type { TypeId } from "@types/rows/type-rows";
import { loanForm } from "../../layout/loan.js";
import { onlyArm, armTag } from "../../layout/union.js";
import { Impossible, type Outcome, type Use } from "@program/targets/control/events";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32, Error } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import { absent, TruthLiteral } from "../../tree/literal.js";
import { operatorAnd, operatorEqual, operatorIsNot, operatorOr } from "../../tree/operator.js";
import { Evaluate } from "../../tree/statement.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { binary, type ExpressionId, load, method0, integer, member } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { constantOperand } from "../values/constant.js";
import { UnionBase, armPlace } from "../values/unions.js";
import { fieldChoice } from "../values/fields.js";
import { kindString, floating } from "@types/domains/domains";
import { nativeChoice, readChoice, testChoice } from "../values/choice.js";
import { widthOf } from "@types/domains/numbers";

export function constantChoice(node: Choose<Use>): boolean {
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        if (arm.guard !== null || (arm.constants === null && rowCount(arm.keys) !== 0)) {
            return false;
        }
    }
    return true;
}

// The answer that the shared compiler proved for a test, or null if both are possible.
export function settled(reading: Reading, frame: Frame, decision: Point | null): boolean | null {
    if (decision === null) {
        return null;
    }
    const event = eventAt(reading.body, decision);
    if (!event.reachable) {
        return null;
    }
    const row = outcomesAt(event, frame.contextAt(event));
    const yes: borrow<Outcome | null> = row.yes;
    const no: borrow<Outcome | null> = row.no;
    const never = yes !== null && is<Impossible>(yes);
    const always = no !== null && is<Impossible>(no);
    return never === always ? null : always;
}

// The decision after which nothing of the arm is tested any more.
export function lastDecision(arm: Arm<Use>): Point | null {
    const count = rowCount(arm.keys);
    return arm.decision !== null || count === 0 ? arm.decision : rowAt(arm.keys, count - 1).decision;
}

// The value that the labels are compared with, and whether an earlier label has excluded `null`.
export class LabelSubject implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly value: ExpressionId;
    readonly present: boolean;

    constructor(type: TypeId, value: ExpressionId, present: boolean) {
        this.type = type;
        this.value = value;
        this.present = present;
    }
}

export function namesNull(reading: Reading, labels: List<ConstantId>): boolean {
    for (let i: uint32 = 0; i < rowCount(labels); i += 1) {
        if (is<AbsentConstant>(reading.program.value(rowAt(labels, i)))) {
            return true;
        }
    }
    return false;
}

// The arm of the union that a number, a truth value or a text belongs to.
function labelArm(reading: Reading, type: TypeId, label: ConstantId): TypeId {
    const constant = reading.program.value(label);
    for (let i: uint32 = 0; i < reading.program.types.memberCount(type); i += 1) {
        const arm = reading.program.types.member(type, i);
        const text = is<TextConstant>(constant) && reading.program.types.kind(arm).same(kindString);
        if (text || (is<ScalarConstant>(constant) && constant.type.same(arm))) {
            return arm;
        }
    }
    throw new Error("A label without an arm of the union");
}

// `x.tag == 5 and x.item_5.value() == 1`
function fieldLabel(frame: mut<Frame>, subject: LabelSubject, arm: TypeId, key: ExpressionId): ExpressionId {
    if (nativeChoice(frame.link, subject.type)) {
        const held = testChoice(frame.link, subject.type, subject.value, arm);
        const value = readChoice(frame.link, subject.type, subject.value, arm);
        const equal = binary(frame.link.tree, operatorEqual, value, key);
        return binary(frame.link.tree, operatorAnd, held, equal);
    }
    const tag = member(frame.link.tree, subject.value, "tag");
    const number = integer(frame.link.tree, armTag(frame.link.program, arm));
    const there = binary(frame.link.tree, operatorEqual, tag, number);
    const base = new UnionBase(subject.type, subject.value, true);
    const item = armPlace(frame.link, base, arm);
    const same = binary(frame.link.tree, operatorEqual, item, key);
    return binary(frame.link.tree, operatorAnd, there, same);
}

// `x is None`, `x == 1`, or `x is not None and x.value()[] == "one"` where `null` is still possible.
function oneLabel(reading: Reading, frame: mut<Frame>, subject: LabelSubject, label: ConstantId): ExpressionId {
    const key = constantOperand(frame.link, reading.program, label);
    const arm = onlyArm(reading.program, subject.type);
    if (storedArms(reading, frame, subject) && !is<AbsentConstant>(reading.program.value(label))) {
        const held = labelArm(reading, subject.type, label);
        return fieldLabel(frame, subject, held, key);
    }
    if (arm === null || is<AbsentConstant>(reading.program.value(label))) {
        return binary(frame.link.tree, operatorEqual, subject.value, key);
    }
    let inside = method0(frame.link.tree, subject.value, "value");
    if (!loanForm(reading.program, arm, false).whole) {
        inside = load(frame.link.tree, inside, false);
    }
    const same = binary(frame.link.tree, operatorEqual, inside, key);
    if (subject.present) {
        return same;
    }
    const none = frame.link.tree.addExpression(absent);
    const there = binary(frame.link.tree, operatorIsNot, subject.value, none);
    return binary(frame.link.tree, operatorAnd, there, same);
}

// Whether the label has to be compared with one stored arm of the union.
export function storedArms(reading: Reading, frame: Frame, subject: LabelSubject): boolean {
    return fieldChoice(frame.link, subject.type) || nativeChoice(frame.link, subject.type);
}

export function nativeMatch(reading: Reading, frame: Frame, node: Choose<Use>, type: TypeId): boolean {
    const kind = reading.program.types.kind(type);
    const domain = kind.domain();
    const whole = domain !== null && !floating(domain) && widthOf(domain) <= 64;
    if (frame.body.canSuspend || (!whole && !kind.same(kindString))) {
        return false;
    }
    let cases: uint32 = 0;
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        const labels: borrow<List<ConstantId> | null> = arm.constants;
        if (labels === null) {
            break;
        }
        if (rowCount(labels) !== 1 || settled(reading, frame, lastDecision(arm)) !== null) {
            return false;
        }
        cases += 1;
    }
    return cases > 1;
}

// subject == 1 or subject == 2
export function labelTest(
    reading: Reading,
    frame: mut<Frame>,
    subject: LabelSubject,
    labels: List<ConstantId>,
): ExpressionId {
    let test = oneLabel(reading, frame, subject, rowAt(labels, 0));
    for (let i: uint32 = 1; i < rowCount(labels); i += 1) {
        const same = oneLabel(reading, frame, subject, rowAt(labels, i));
        test = binary(frame.link.tree, operatorOr, test, same);
    }
    return test;
}

// A test that decides nothing. Its effects stay, and a name counts as used.
export function discard(frame: mut<Frame>, test: ExpressionId): void {
    if (!is<TruthLiteral>(frame.link.tree.expressions.at(test))) {
        frame.statement(new Evaluate(test, false));
    }
}
