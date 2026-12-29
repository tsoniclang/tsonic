import { type uint32, is, Error } from "@platform/core";
import { rowCount, rowAt } from "@platform/list";
import { IdList } from "@base/identity/list";
import { Path, Impossible, BoundCheck, Proven, TestOnly } from "@program/targets/control/events";
import { ConstructorBody } from "@program/targets/control/bodies";
import { Producer } from "@core/bodies/statements";
import { type Point } from "@core/bodies/structure";
import { kindArray } from "@types/domains/domains";
import {
    Declare as Local,
    Storage,
    Hold,
    Assign,
    Declare as Declaration,
    Evaluate as EvaluateValue,
    Branch as If,
    LoopHead,
    Repeat,
    Jump,
    Traversal as Iterator,
    Match,
    MatchArm,
    Handled,
    Finalized,
    Cases,
    Group,
    Decompose,
    Destination,
    Remainder,
    BindingPattern,
    ErrorValue,
    Offer as YieldValue,
    IndexGuard,
    Bisect,
    exitLoop,
    type Statement,
} from "../../tree/statement.js";
import { Negated, Truth, IfValue, TailValue, Binary, Optional, Matches } from "../../tree/expression.js";
import { Type, Parameter } from "../../tree/type.js";
import { rustEqual } from "../../tree/operator.js";
import { type Block } from "../../tree/block.js";
import { type Binding } from "../../tree/binding.js";
import { fieldPath } from "../../layout/packed.js";
import { type ExpressionId } from "../frame/frame.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { placeText } from "../frame/link.js";
import { writeUse, operand } from "../expressions/expression.js";
import { completeReceiver } from "../expressions/construction.js";
import { arithmetic, checked } from "../values/number.js";
import { finishScope } from "../cleanup/entries.js";
import { applyChanges } from "../cleanup/ends.js";
import { suspend } from "../suspension/resume.js";
import { replace } from "./stores.js";
import { request, deliver, close } from "./iteration.js";
import { depart } from "./exits.js";
import { Literal } from "@core/bodies/expressions";

import {
    Sequence,
    Evaluate,
    Declare,
    Destructure,
    PatternCheck,
    Store,
    Update,
    Split,
    Branch,
    Choose,
    Loop,
    Traversal,
    Protected,
    ReturnValue,
    ThrowValue,
    BreakLoop,
    ContinueLoop,
    CloseBody,
    Offer,
} from "@core/bodies/statements";
import type { StatementRef } from "@core/bodies/structure";
import type { mut } from "@platform/core";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";

export function writeStatement(frame: mut<Frame>, id: StatementRef): void {
    const node = frame.body.statement(id).kind;
    if (is<Sequence>(node)) return writeSequence(frame, id, node);
    if (is<Evaluate<Use>>(node)) return writeEvaluate(frame, id, node);
    if (is<Declare<Use>>(node)) return writeDeclare(frame, id, node);
    if (is<Destructure<Use>>(node)) return writeDestructure(frame, id, node);
    if (is<PatternCheck<Use>>(node)) return writePatternCheck(frame, id, node);
    if (is<Store<Use>>(node)) return writeStore(frame, id, node);
    if (is<Update<Use>>(node)) return writeUpdate(frame, id, node);
    if (is<Split<Use>>(node)) return writeSplit(frame, id, node);
    if (is<Branch<Use>>(node)) return writeBranch(frame, id, node);
    if (is<Choose<Use>>(node)) return writeChoose(frame, id, node);
    if (is<Loop<Use>>(node)) return writeLoop(frame, id, node);
    if (is<Traversal<Use, Suspension, ItemDelivery>>(node)) return writeTraversal(frame, id, node);
    if (is<Protected>(node)) return writeProtected(frame, id, node);
    if (is<ReturnValue<Use>>(node)) return writeReturnValue(frame, id, node);
    if (is<ThrowValue<Use>>(node)) return writeThrowValue(frame, id, node);
    if (is<BreakLoop>(node)) return writeBreakLoop(frame, id, node);
    if (is<ContinueLoop>(node)) return writeContinueLoop(frame, id, node);
    if (is<CloseBody>(node)) return writeCloseBody(frame, id, node);
    return writeOffer(frame, id, node);
}

function writeSequence(frame: mut<Frame>, id: StatementRef, node: Sequence): void {
    const region = rowAt(frame.cleanup.regions, node.scope.position);
    finishScope(frame, region);
    point(frame, node.enter);
    for (let i: uint32 = 0; i < rowCount(node.children); i += 1) writeStatement(frame, rowAt(node.children, i));
    point(frame, node.fallthrough);
}

function writeEvaluate(frame: mut<Frame>, id: StatementRef, node: Evaluate<Use>): void {
    const result = writeUse(frame, node.value);
    if (result !== null) frame.statement(new EvaluateValue(result));
}

function writeDeclare(frame: mut<Frame>, id: StatementRef, node: Declare<Use>): void {
    const initial = node.initial;
    const value = initial === null ? null : writeUse(frame, initial);
    const name = frame.name(node.binding);
    const parameter = new Parameter(name, frame.type(node.binding));
    if (frame.link.tree.bindings.at(name).manual) frame.statement(new Storage(parameter, false));
    else frame.statement(new Local(parameter));
    if (value !== null) frame.statement(new Assign(name, value));
    point(frame, node.complete);
}

function writeDestructure(frame: mut<Frame>, id: StatementRef, node: Destructure<Use>): void {
    const source = operand(frame, node.source);
    const type = frame.body.expression(node.source.expression).type;
    const fixed = frame.link.program.types.kind(type).same(kindArray);
    let named = new IdList<Destination>();
    let gap: uint32 = 0;
    let rest: Remainder | null = null;
    let structure: string | null = null;
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        const binding = part.binding;
        const key = part.selector;
        const index = key === null ? null : operand(frame, key);
        if (part.rest) {
            const tail = binding === null ? null : frame.name(binding);
            rest = new Remainder(null, null, tail, fixed, gap);
        } else if (binding === null) gap += 1;
        else {
            const position = part.field;
            const field =
                position === null ? "" : fieldPath(frame.link.program, frame.link.layout.fields, type, position);
            if (position !== null) structure = frame.link.layout.structs.path(type);
            named.append(frame.link.tree.destinations.add(new Destination(gap, frame.name(binding), index, field)));
            gap = 0;
        }
        point(frame, part.acquire);
    }
    const targets = frame.link.tree.destinations.run(named);
    frame.statement(new Decompose(source, targets, rest, rowCount(node.parts), new BindingPattern(structure, true)));
    point(frame, node.complete);
}

function writePatternCheck(frame: mut<Frame>, id: StatementRef, node: PatternCheck<Use>): void {
    const limit = operand(frame, node.limit);
    const event = eventAt(frame.body, node.check);
    const check = event.check;
    if (is<BoundCheck>(check) && (is<Proven>(check.policy) || (is<TestOnly>(check.policy) && !frame.link.layout.test)))
        return;
    const outcome = outcomesAt(event, frame.context).failed;
    if (is<Path>(outcome)) {
        frame.begin();
        depart(frame, outcome.transfer);
        const failed = frame.end();
        frame.statement(new IndexGuard(limit, node.index, failed, placeText(frame.link.program, event.site)));
    }
}

function writeStore(frame: mut<Frame>, id: StatementRef, node: Store<Use>): void {
    const place = operand(frame, node.place);
    const condition = node.condition;
    if (condition === null) {
        testStore(frame, node, place);
        return;
    }
    point(frame, condition.old);
    const old = condition.presence ? frame.expression(new Matches(place, true)) : place;
    const test = condition.when ? old : frame.expression(new Negated(old));
    frame.begin();
    testStore(frame, node, place);
    const yes = frame.end();
    const no = empty(frame);
    frame.statement(new If(test, yes, no));
}

function writeUpdate(frame: mut<Frame>, id: StatementRef, node: Update<Use>): void {
    const place = operand(frame, node.place);
    const temporary = frame.fresh();
    frame.statement(new Hold(temporary, place));
    point(frame, node.old);
    const old = frame.link.tree.read(temporary);
    const right = operand(frame, node.right);
    const event = eventAt(frame.body, node.compute);
    const op = arithmetic(node.operation);
    const value =
        event.check !== null
            ? checked(frame.link.tree, node.operation, old, right, placeText(frame.link.program, event.site))
            : op === null
              ? null
              : frame.expression(new Binary(old, op, right));
    if (value === null) throw new Error("Missing Rust arithmetic operation");
    replace(frame, node.replace, place, value, node.install);
}

function writeSplit(frame: mut<Frame>, id: StatementRef, node: Split<Use>): void {
    const source = operand(frame, node.source);
    const at = operand(frame, node.at);
    point(frame, node.begin);
    frame.statement(new Bisect(source, at, frame.name(node.left), frame.name(node.right), node.mode.mutable()));
    point(frame, node.end);
}

function writeBranch(frame: mut<Frame>, id: StatementRef, node: Branch<Use>): void {
    const test = operand(frame, node.test);
    const yes = block(frame, node.yes);
    const no = block(frame, node.no);
    frame.statement(new If(test, yes, no));
}

function writeChoose(frame: mut<Frame>, id: StatementRef, node: Choose<Use>): void {
    const subject = operand(frame, node.subject);
    let native = true;
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        if (
            arm.guard !== null ||
            rowCount(arm.keys) !== 1 ||
            !is<Literal>(frame.body.expression(rowAt(arm.keys, 0).expression).kind)
        )
            native = false;
    }
    if (!native) {
        const temporary = frame.fresh();
        frame.statement(new Hold(temporary, subject));
        const value = frame.link.tree.read(temporary);
        selectionArm(frame, value, node, 0);
        return;
    }
    let arms = new IdList<MatchArm>();
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        const key = operand(frame, rowAt(arm.keys, 0));
        const body = block(frame, arm.body);
        arms.append(frame.link.tree.arms.add(new MatchArm(key, body)));
    }
    const other = block(frame, node.miss);
    frame.statement(new Match(subject, frame.link.tree.arms.run(arms), other));
}

function writeLoop(frame: mut<Frame>, id: StatementRef, node: Loop<Use>): void {
    const initial = node.initial;
    if (initial !== null) writeStatement(frame, initial);
    const label = id.position;
    const parent = frame.link.tree.openLoop(label, node.step === null && !node.testAfterBody);
    const condition = node.test;
    frame.begin();
    const test = condition === null || node.testAfterBody ? null : operand(frame, condition);
    const prepare = frame.end();
    const body = block(frame, node.body);
    frame.begin();
    const step = node.step;
    if (step !== null) writeStatement(frame, step);
    if (condition !== null && node.testAfterBody) {
        const value = operand(frame, condition);
        const inverted = frame.expression(new Negated(value));
        frame.begin();
        frame.statement(exitLoop(label));
        const yes = frame.end();
        const no = empty(frame);
        frame.statement(new If(inverted, yes, no));
    }
    const next = frame.end();
    const head = new LoopHead(prepare, test, frame.link.tree.outer(label), frame.link.tree.step(label));
    frame.link.tree.directLoop = parent;
    frame.statement(new Repeat(label, body, next, null, head));
}

function writeTraversal(frame: mut<Frame>, id: StatementRef, node: Traversal<Use, Suspension, ItemDelivery>): void {
    const source = operand(frame, node.source);
    const previous = frame.currentLoop;
    const oldCursor = frame.cursor;
    const oldIterator = frame.iterator;
    frame.iterator = null;
    frame.currentLoop = id.position;
    if (is<Producer>(node.protocol)) {
        const cursor = frame.fresh();
        const wrapped = frame.expression(new Optional(source));
        frame.statement(new Hold(cursor, wrapped));
        frame.cursor = cursor;
    }
    const parent = frame.link.tree.openLoop(id.position, true);
    frame.begin();
    request(frame, node, source);
    const item = frame.local(node.item);
    deliver(frame, node, item);
    writeStatement(frame, node.body);
    const body = frame.end();
    const none = empty(frame);
    const head = new LoopHead(none, null, frame.link.tree.outer(id.position), false);
    const iter = frame.iterator;
    const scan = iter === null ? null : new Iterator(id.position, iter);
    frame.link.tree.directLoop = parent;
    frame.statement(new Repeat(id.position, body, none, scan, head));
    close(frame, node);
    frame.currentLoop = previous;
    frame.cursor = oldCursor;
    frame.iterator = oldIterator;
}

function writeProtected(frame: mut<Frame>, id: StatementRef, node: Protected): void {
    const finalizer = node.finalizer;
    if (finalizer === null) {
        protectedBody(frame, node);
        point(frame, node.after);
        return;
    }
    const start = frame.routes.count();
    frame.begin();
    protectedBody(frame, node);
    const body = frame.end();
    const cleanup = block(frame, finalizer);
    frame.statement(new Finalized(finalizer.position, body, cleanup));
    let routes = new IdList<Statement>();
    for (let i: uint32 = start; i < frame.routes.count(); i += 1) {
        if (frame.routeLabels.at(i) === finalizer.position) routes.append(frame.routes.at(i));
    }
    if (routes.count() > 0) {
        const arms = frame.link.tree.block(routes);
        frame.statement(new Cases(finalizer.position, arms));
    }
    point(frame, node.after);
}

function writeReturnValue(frame: mut<Frame>, id: StatementRef, node: ReturnValue<Use>): void {
    const input = node.value;
    const form = frame.body.form;
    const value =
        input !== null
            ? operand(frame, input)
            : is<ConstructorBody>(form)
              ? completeReceiver(frame, form.receiver)
              : null;
    leave(frame, id, value);
}

function writeThrowValue(frame: mut<Frame>, id: StatementRef, node: ThrowValue<Use>): void {
    const value = operand(frame, node.error);
    frame.statement(new ErrorValue(value));
    leave(frame, id, null);
}

function writeBreakLoop(frame: mut<Frame>, id: StatementRef, node: BreakLoop): void {
    leave(frame, id, null);
}

function writeContinueLoop(frame: mut<Frame>, id: StatementRef, node: ContinueLoop): void {
    leave(frame, id, null);
}

function writeCloseBody(frame: mut<Frame>, id: StatementRef, node: CloseBody): void {
    leave(frame, id, null);
}

function writeOffer(frame: mut<Frame>, id: StatementRef, node: Offer<Use, Suspension>): void {
    const value = operand(frame, node.value);
    const wait = node.waiting;
    for (let i: uint32 = 0; i < rowCount(wait.cases); i += 1) {
        const active = rowAt(wait.cases, i);
        if (active.context !== frame.context) continue;
        suspend(frame, wait, active);
        const policy = frame.link.layout.releasePolicy(frame.body.expression(node.value.expression).type);
        frame.statement(new YieldValue(value, policy, frame.closing));
        return;
    }
}

function block(frame: mut<Frame>, id: StatementRef | null): Block {
    frame.begin();
    if (id !== null) writeStatement(frame, id);
    return frame.end();
}
function point(frame: mut<Frame>, at: Point): void {
    const event = eventAt(frame.body, at);
    if (!event.reachable) return;
    applyChanges(frame, event.changes);
    const outcome = outcomesAt(event, frame.context).completed;
    if (is<Path>(outcome)) depart(frame, outcome.transfer);
}
function leave(frame: mut<Frame>, id: StatementRef, value: ExpressionId | null): void {
    const previous = frame.result;
    frame.result = value;
    const events = frame.body.statement(id).events;
    for (let i: uint32 = 0; i < rowCount(events); i += 1) {
        const event = rowAt(events, i);
        if (!event.reachable) continue;
        const answers = outcomesAt(event, frame.context);
        const exit = answers.left;
        if (is<Path>(exit)) {
            depart(frame, exit.transfer);
            frame.result = previous;
            return;
        }
    }
    frame.result = previous;
}
function empty(frame: mut<Frame>): Block {
    frame.begin();
    return frame.end();
}
function testStore(frame: mut<Frame>, node: Store<Use>, place: ExpressionId): void {
    const value = operand(frame, node.value);
    replace(frame, node.replace, place, value, node.install);
}
function selectionArm(frame: mut<Frame>, subject: ExpressionId, node: Choose<Use>, index: uint32): void {
    if (index === rowCount(node.arms)) {
        const miss = node.miss;
        if (miss !== null) writeStatement(frame, miss);
        return;
    }
    const arm = rowAt(node.arms, index);
    let test = frame.expression(new Truth(false));
    for (let i: uint32 = 0; i < rowCount(arm.keys); i += 1) {
        frame.begin();
        const key = operand(frame, rowAt(arm.keys, i));
        const compare = frame.expression(new Binary(subject, rustEqual, key));
        const prefix = frame.end();
        const next = prefix.count === 0 ? compare : frame.expression(new TailValue(prefix, compare));
        const yes = frame.expression(new Truth(true));
        test = i === 0 ? next : frame.expression(new IfValue(test, yes, next));
    }
    const guard = arm.guard;
    if (guard !== null) {
        frame.begin();
        const condition = operand(frame, guard);
        const prepared = frame.end();
        const value = frame.expression(new TailValue(prepared, condition));
        const no = frame.expression(new Truth(false));
        test = frame.expression(new IfValue(test, value, no));
    }
    const yes = block(frame, arm.body);
    frame.begin();
    selectionArm(frame, subject, node, index + 1);
    const no = frame.end();
    frame.statement(new If(test, yes, no));
}
function protectedBody(frame: mut<Frame>, node: Protected): void {
    const handler = node.handler;
    if (handler === null) {
        writeStatement(frame, node.body);
        return;
    }
    const error = handler.error;
    const name = error === null ? frame.handler(handler.body.position) : frame.name(error);
    const type = error === null ? new Type("tsonic_runtime::Failure", null, null, null) : frame.type(error);
    frame.statement(new Local(new Parameter(name, type)));
    const body = block(frame, node.body);
    const caught = block(frame, handler.body);
    frame.statement(new Handled(name, body, caught, true));
}
