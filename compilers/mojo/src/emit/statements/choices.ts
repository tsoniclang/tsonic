import { TypeTest, type ExpressionKind } from "@core/bodies/expressions";
import type { Invocation } from "@program/targets/control/bodies";
import type { Suspension } from "@program/targets/control/events";
import { absence } from "../../layout/union.js";
import type { Arm, Choose } from "@core/bodies/statements";
import type { Point } from "@core/bodies/structure";
import { AbsentConstant, ScalarConstant, TextConstant } from "@core/storage/constant";
import type { ConstantId } from "@core/storage/constant";
import { is, Error } from "@platform/core";
import type { borrow, ImplicitlyCopyable, mut, uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { List } from "@platform/list";
import { Impossible } from "@program/targets/control/events";
import type { Outcome, Use } from "@program/targets/control/events";
import { kindString, floating } from "@types/domains/domains";
import { widthOf } from "@types/domains/numbers";
import type { TypeId } from "@types/rows/type-rows";
import { complete } from "../cleanup/entries.js";
import { required } from "../expressions/expression.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { binary, negated, truth } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { decide } from "../frame/signals.js";
import type { Reading } from "../frame/source.js";
import { resumed } from "../suspension/resume.js";
import { nativeChoice } from "../values/choice.js";
import { constantOperand } from "../values/constant.js";
import { fieldChoice } from "../values/fields.js";
import { type UnionBase, armPlace, holdsArm } from "../values/unions.js";
import { presentTest } from "../values/union.js";
import { onlyArm } from "../../layout/union.js";
import { absent, TruthLiteral } from "../../tree/literal.js";
import { operatorAnd, operatorEqual, operatorIsNot, operatorOr } from "../../tree/operator.js";
import { Evaluate, Assign, If } from "../../tree/statement.js";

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
    readonly base: UnionBase;
    readonly present: boolean;
    constructor(base: UnionBase, present: boolean) {
        this.base = base;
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

export function excludesNull(reading: Reading, arm: Arm<Use>): boolean {
    if (arm.guard !== null) {
        return false;
    }
    const labels: borrow<List<ConstantId> | null> = arm.constants;
    if (labels !== null) {
        return namesNull(reading, labels);
    }
    for (let i: uint32 = 0; i < rowCount(arm.keys); i += 1) {
        const key = rowAt(arm.keys, i);
        const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(key.expression).kind;
        if (is<TypeTest<Use>>(kind) && rowCount(kind.types) === 1 && absence(reading.program, rowAt(kind.types, 0))) {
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

// Test the declared alternative before projecting its loan or scalar.
function fieldLabel(frame: mut<Frame>, subject: LabelSubject, arm: TypeId, key: ExpressionId): ExpressionId {
    const base = subject.base;
    const there = holdsArm(frame.link, base, arm);
    const item = armPlace(frame.link, base, arm);
    const same = binary(frame.link.tree, operatorEqual, item, key);
    return binary(frame.link.tree, operatorAnd, there, same);
}

// `x is None`, `x == 1`, or `x is not None and x.value()[] == "one"` where `null` is still possible.
function oneLabel(reading: Reading, frame: mut<Frame>, subject: LabelSubject, label: ConstantId): ExpressionId {
    const key = constantOperand(frame.link, reading.program, label);
    const base = subject.base;
    const arm = onlyArm(reading.program, base.type);
    if (!storedArms(reading, frame, subject)) {
        return binary(frame.link.tree, operatorEqual, base.value, key);
    }
    if (is<AbsentConstant>(reading.program.value(label))) {
        const present = presentTest(frame.link, base.type, base.value, base.read);
        return negated(frame.link.tree, present);
    }
    if (arm === null) {
        const held = labelArm(reading, base.type, label);
        return fieldLabel(frame, subject, held, key);
    }
    const inside = armPlace(frame.link, base, arm);
    const same = binary(frame.link.tree, operatorEqual, inside, key);
    if (subject.present) {
        return same;
    }
    const none = frame.link.tree.addExpression(absent);
    const there = binary(frame.link.tree, operatorIsNot, base.value, none);
    return binary(frame.link.tree, operatorAnd, there, same);
}

// Whether the label has to be compared with one stored arm of the union.
export function storedArms(reading: Reading, frame: Frame, subject: LabelSubject): boolean {
    return (
        onlyArm(reading.program, subject.base.type) !== null ||
        fieldChoice(frame.link, subject.base.type) ||
        nativeChoice(frame.link, subject.base.type)
    );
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

export function writeKeys(
    reading: Reading,
    frame: mut<Frame>,
    keys: List<Use>,
    at: uint32,
    found: ExpressionId | null,
): ExpressionId {
    if (at >= rowCount(keys) || !reading.body.expression(rowAt(keys, at).expression).reachable) {
        return found ?? truth(frame.link.tree, false);
    }
    const key = rowAt(keys, at);
    const hit = required(reading, frame, key);
    let name = hit;
    if (found === null) {
        name = frame.body.canSuspend ? frame.choice(hit) : frame.temporary(hit, false);
    } else {
        frame.statement(new Assign(found, hit));
        name = found;
    }
    decide(reading, frame, key.decision);
    if (at + 1 < rowCount(keys)) {
        const miss = negated(frame.link.tree, name);
        const start = frame.mark();
        frame.begin();
        writeKeys(reading, frame, keys, at + 1, name);
        const rest = frame.end();
        if (rest.count !== 0) {
            const end = frame.mark();
            resumed(frame, start, end, new If(miss, rest, null));
        }
    }
    if (key.decision !== null) {
        complete(reading, frame, key.decision);
    }
    return name;
}
