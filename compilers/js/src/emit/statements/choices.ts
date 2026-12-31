import { type mut, type borrow } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Arm } from "@core/bodies/statements";
import type { Use } from "@program/targets/control/events";
import { Assign } from "../../tree/expression.js";
import { Binding } from "../../tree/binding.js";
import { TruthLiteral } from "../../tree/literal.js";
import { operatorNot } from "../../tree/operator.js";
import { Group, If, Variable } from "../../tree/statement.js";
import type { Block } from "../../tree/block.js";
import { complete } from "../cleanup/entries.js";
import { decision } from "../expressions/result.js";
import { writeUse } from "../expressions/expression.js";
import { type ExpressionId, reference, unary } from "../frame/expression.js";
import { Stored } from "../frame/address.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

function matchKeys(frame: mut<Frame>, source: Source, arm: Arm<Use>): ExpressionId {
    const count = rowCount(arm.keys);
    if (count === 1 && arm.decision === null) {
        const use = rowAt(arm.keys, 0);
        const raw = writeUse(frame, source, use);
        return decision(frame, source, use, raw, false).value;
    }
    const matched = frame.link.tree.bindings.add(new Binding("matched", 1));
    frame.statement(new Variable(matched, null));
    const flag = reference(frame.link.tree, matched);
    let rest: Block | null = null;
    for (let i = count; i > 0; i -= 1) {
        if (i > 1) {
            frame.enter();
        }
        const use = rowAt(arm.keys, i - 1);
        const raw = writeUse(frame, source, use);
        const key = decision(frame, source, use, raw, false);
        const set = frame.link.tree.addExpression(new Assign(flag, key.value));
        frame.effect(set);
        if (rest !== null) {
            const miss = unary(frame.link.tree, operatorNot, flag);
            frame.statement(new If(miss, rest, null));
        }
        const finish = use.decision;
        if (finish !== null) {
            complete(frame, source, finish);
        }
        if (i > 1) {
            const items = frame.leave();
            rest = frame.link.tree.block(items);
        }
    }
    return flag;
}

export function comparison(
    frame: mut<Frame>,
    source: Source,
    arm: Arm<Use>,
    hit: Block | null,
    miss: Block | null,
): Block {
    frame.enter();
    const keys = matchKeys(frame, source, arm);
    const group = arm.decision;
    const match = group === null ? keys : decision(frame, source, group, new Stored(keys, null), false).value;
    const guard: borrow<Use | null> = arm.guard;
    const found = guard === null ? match : frame.keep(match, "matched");
    let accepted = found;
    if (guard !== null) {
        const take = frame.link.tree.bindings.add(new Binding("accepted", 1));
        const no = frame.link.tree.addExpression(new TruthLiteral(false));
        frame.statement(new Variable(take, no));
        accepted = reference(frame.link.tree, take);
        frame.enter();
        const raw = writeUse(frame, source, guard);
        const passed = decision(frame, source, guard, raw, false);
        const set = frame.link.tree.addExpression(new Assign(accepted, passed.value));
        frame.effect(set);
        const items = frame.leave();
        const test = frame.link.tree.block(items);
        frame.statement(new If(found, test, null));
    }
    if (hit !== null) {
        frame.statement(new If(accepted, hit, miss));
    } else {
        frame.effect(accepted);
    }
    if (guard !== null) {
        const end = guard.decision;
        if (end !== null) {
            frame.enter();
            complete(frame, source, end);
            const resume = frame.leave();
            if (resume.count() !== 0) {
                const after = frame.link.tree.block(resume);
                frame.statement(new If(found, after, null));
            }
        }
    }
    if (group !== null) {
        complete(frame, source, group);
    } else if (rowCount(arm.keys) === 1) {
        const join = rowAt(arm.keys, 0).decision;
        if (join !== null) {
            complete(frame, source, join);
        }
    }
    if (hit === null && miss !== null) {
        frame.statement(new Group(null, miss));
    }
    const items = frame.leave();
    return frame.link.tree.block(items);
}
