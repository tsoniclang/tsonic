import type { Point } from "@core/bodies/structure";
import type { Arm, Choose } from "@core/bodies/statements";
import type { ConstantId } from "@core/storage/constant";
import { Impossible, type Outcome, type Use } from "@program/targets/control/events";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import { TruthLiteral } from "../../tree/literal.js";
import { operatorEqual, operatorOr } from "../../tree/operator.js";
import { Evaluate } from "../../tree/statement.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { binary, type ExpressionId } from "../frame/expression.js";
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

// subject == 1 or subject == 2
export function labelTest(
    reading: Reading,
    frame: mut<Frame>,
    subject: ExpressionId,
    labels: List<ConstantId>,
): ExpressionId {
    const first = constantOperand(frame.link, reading.program, rowAt(labels, 0));
    let test = binary(frame.link.tree, operatorEqual, subject, first);
    for (let i: uint32 = 1; i < rowCount(labels); i += 1) {
        const key = constantOperand(frame.link, reading.program, rowAt(labels, i));
        const same = binary(frame.link.tree, operatorEqual, subject, key);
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
