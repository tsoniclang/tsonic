import { conditionRole } from "@program/targets/selection/suggestions";
import { Type } from "../../tree/type.js";
import { Choose, type Arm } from "@core/bodies/statements";
import { type Use, Outcomes, Impossible } from "@program/targets/control/events";
import { rowCount, rowAt } from "@platform/list";
import { type Frame, discard } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import {
    Assign,
    Evaluate as NativeEvaluate,
    If,
    Declare as NativeDeclare,
    Goto,
    BlockStatement,
    Return,
    Raise,
    type Statement,
} from "../../tree/statement.js";
import { Child, Negated, Syntax, Reference, Literal, type Expression } from "../../tree/expression.js";
import { completedAt, completeAt } from "../cleanup/entries.js";
import { writeUse } from "../expressions/expression.js";
import { samePoint } from "@core/bodies/structure";
import { finishValue } from "../expressions/calls.js";
import { eventAt, decisionAt } from "../frame/events.js";

export function labels(type: Type, node: Choose<Use>): boolean {
    if (!type.scalar && type.keyword !== "string") {
        return false;
    }
    if (type.keyword === "float" || type.keyword === "double" || type.wideInteger()) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        if (arm.guard !== null || (rowCount(arm.keys) !== 0 && arm.constants === null)) {
            return false;
        }
    }
    return true;
}

function writeKeys(frame: mut<Frame>, source: Source, arm: Arm<Use>, index: uint32, result: uint32 | null): void {
    const key = rowAt(arm.keys, index);
    const value = writeTest(frame, source, key);
    const more = index + 1 < rowCount(arm.keys);
    if (result !== null) {
        frame.emit(new Assign(result, value, "="));
    } else if (!more) {
        const ignored = frame.add(new Syntax(["_ = ", ""], [value]));
        frame.emit(new NativeEvaluate(ignored));
    }
    if (more) {
        const rest = frame.routine.child();
        frame.routine.enter(rest);
        writeKeys(frame, source, arm, index + 1, result);
        frame.routine.leave();
        const test = result === null ? value : result;
        const no = frame.add(new Negated(new Child(test)));
        frame.emit(new If(no, rest, null));
    }
    const decision = key.decision;
    if (decision !== null && completedAt(source, decision)) {
        completeAt(frame, source, decision);
    }
}

export function writeTest(frame: mut<Frame>, source: Source, use: Use): uint32 {
    const observed = writeUse(frame, source, use);
    const decision = use.decision;
    const value =
        decision !== null && samePoint(decision, use.handoff)
            ? observed
            : finishValue(frame, source, use.handoff, observed, "");
    if (decision === null) {
        return value;
    }
    const event = eventAt(source.body, decision);
    if (!event.reachable || !is<Outcomes>(event.outcomes)) {
        return value;
    }
    const outcomes = event.at(0);
    const no = is<Impossible>(outcomes.no);
    const yes = is<Impossible>(outcomes.yes);
    if (no === yes) {
        return value;
    }
    const predicate: borrow<Expression> = frame.routine.expressions[value];
    if (is<Literal>(predicate) && predicate.type.keyword === "bool") {
        return value;
    }
    discard(frame, value);
    return frame.add(new Syntax([no ? "true" : "false"], []));
}

export function testArm(
    frame: mut<Frame>,
    source: Source,
    arm: Arm<Use>,
    last: boolean,
    joins: mut<uint32[]>,
): uint32 | null {
    const search = frame.routine.current;
    const next = frame.nextLabel;
    let rejected = false;
    frame.nextLabel += 1;
    const guard: borrow<Use | null> = arm.guard;
    for (let j: uint32 = 0; j < 2; j += 1) {
        const joint = arm.decision;
        const keys = rowCount(arm.keys);
        if (j === 0 && joint === null && (keys > 1 || (last && keys !== 0))) {
            writeKeys(frame, source, arm, 0, null);
            if (!source.body.statement(arm.body).reachable) {
                rejected = true;
                frame.emit(new Goto(next));
            }
            continue;
        }
        const point =
            j === 0
                ? joint !== null || rowCount(arm.keys) === 0
                    ? joint
                    : rowAt(arm.keys, 0).decision
                : guard === null
                  ? null
                  : guard.decision;
        if (point !== null && completedAt(source, point)) {
            const work = frame.routine.child();
            frame.routine.enter(work);
            completeAt(frame, source, point);
            frame.routine.leave();
            if (frame.routine.blocks[work].nodes.len() !== 0) {
                frame.routine.leave();
                const slot = frame.temporary(new Type("bool"), conditionRole.names(null));
                const initial = frame.add(new Syntax(["false"], []));
                frame.emit(new NativeDeclare(slot, initial, false));
                const reached = frame.add(new Reference(slot));
                const join = frame.routine.child();
                frame.routine.enter(join);
                frame.emit(new If(reached, work, null));
                frame.routine.leave();
                joins.push(join);
                frame.routine.enter(search);
                const active = frame.add(new Syntax(["true"], []));
                frame.emit(new Assign(reached, active, "="));
            }
        }
        let condition: uint32;
        if (j === 0 && joint !== null) {
            const slot = frame.temporary(new Type("bool"), conditionRole.names(null));
            frame.emit(new NativeDeclare(slot, null, false));
            condition = frame.add(new Reference(slot));
            writeKeys(frame, source, arm, 0, condition);
            decisionAt(frame, source, joint);
        } else if (j === 0 && rowCount(arm.keys) !== 0) {
            condition = writeTest(frame, source, rowAt(arm.keys, 0));
        } else if (j === 1 && guard !== null) {
            condition = writeTest(frame, source, guard);
        } else {
            continue;
        }
        rejected = true;
        const reject = frame.routine.child();
        frame.routine.enter(reject);
        frame.emit(new Goto(next));
        frame.routine.leave();
        const no = frame.add(new Negated(new Child(condition)));
        frame.emit(new If(no, reject, null));
    }
    return rejected ? next : null;
}

export function appendArm(frame: mut<Frame>, body: uint32): boolean {
    const end = frame.routine.blocks[body].departs;
    let scope = false;
    for (const id of frame.routine.blocks[body].nodes) {
        const node: borrow<Statement> = frame.routine.statements[id];
        if (!is<NativeEvaluate | Assign | Return | Raise>(node)) {
            scope = true;
            break;
        }
    }
    if (scope) {
        frame.emit(new BlockStatement(body));
    } else {
        frame.routine.appendPrefix(body);
    }
    return !end;
}
