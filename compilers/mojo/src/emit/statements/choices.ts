import type { Point } from "@core/bodies/structure";
import type { Arm, Choose } from "@core/bodies/statements";
import { AbsentConstant, type ConstantId } from "@core/storage/constant";
import type { TypeId } from "@types/rows/type-rows";
import { loanForm } from "../../layout/loan.js";
import { onlyArm } from "../../layout/union.js";
import { Impossible, type Outcome, type Use } from "@program/targets/control/events";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import { absent, TruthLiteral } from "../../tree/literal.js";
import { operatorAnd, operatorEqual, operatorIsNot, operatorOr } from "../../tree/operator.js";
import { Evaluate } from "../../tree/statement.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { binary, type ExpressionId, load, method0 } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { constantOperand } from "../values/constant.js";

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

// `x is None`, `x == 1`, or `x is not None and x.value()[] == "one"` where `null` is still possible.
function oneLabel(reading: Reading, frame: mut<Frame>, subject: LabelSubject, label: ConstantId): ExpressionId {
    const key = constantOperand(frame.link, reading.program, label);
    const arm = onlyArm(reading.program, subject.type);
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
