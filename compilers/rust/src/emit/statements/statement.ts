import type { ExpressionKind } from "@core/bodies/expressions";
import type { Invocation } from "@program/targets/control/bodies";
import { pack } from "../values/arm.js";
import { optionalPayload } from "@program/types/type-contents";
import type { ClosureKey } from "@core/storage/key";
import { Return as NativeReturn } from "../../tree/statement.js";
import { Raise } from "@program/targets/control/events";
import { Task, SequenceBody, AsyncSequence } from "@program/targets/control/bodies";
import { Call, FunctionValue } from "@core/bodies/expressions";
import { Id } from "@base/identity/id";
import type { Source } from "../frame/source.js";
import type { borrow } from "@platform/core";
import type { StatementKind } from "@core/bodies/statements";
import type { Fault } from "@types/domains/operators";
import type { Outcome } from "@program/targets/control/events";
import type { List } from "@platform/list";
import type { Event as SharedEvent } from "@program/targets/control/events";
import { type uint32, is, Error } from "@platform/core";
import { rowCount, rowAt } from "@platform/list";
import { IdList } from "@base/identity/list";
import { Path, ContinueHere, Impossible, BoundCheck, Proven, TestOnly } from "@program/targets/control/events";
import { ConstructorBody } from "@program/targets/control/bodies";
import { Producer } from "@core/bodies/statements";
import { Point } from "@core/bodies/structure";
import { kindArray, kindList } from "@types/domains/domains";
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

import { type Block } from "../../tree/block.js";
import { type Binding } from "../../tree/binding.js";
import { fieldPath } from "../../layout/packed.js";
import { type ExpressionId } from "../frame/frame.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { placeText } from "../frame/link.js";
import { writeUse, writeExpression, operand } from "../expressions/expression.js";
import { completeReceiver } from "../expressions/construction.js";
import { arithmetic, checked } from "../values/number.js";
import { finishScope } from "../cleanup/entries.js";
import { applyChanges } from "../cleanup/ends.js";
import { suspend } from "../suspension/resume.js";
import { save } from "../expressions/places.js";
import { replace } from "./stores.js";
import { TraversalInput, request, deliver, close } from "./iteration.js";
import { depart, chainStart, writeChain, directFinish } from "./exits.js";
import type { ConstantId } from "@core/storage/constant";
import type { Expression } from "../../tree/expression.js";
import { constant } from "../values/constant.js";
import { Forms } from "../types/typing.js";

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

export function writeStatement(frame: mut<Frame>, page: Source, id: StatementRef): void {
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(id).kind;
    if (is<Sequence>(node)) {
        return writeSequence(frame, page, id, node);
    }
    if (is<Evaluate<Use>>(node)) {
        return writeEvaluate(frame, page, id, node);
    }
    if (is<Declare<Use>>(node)) {
        return writeDeclare(frame, page, id, node);
    }
    if (is<Destructure<Use>>(node)) {
        return writeDestructure(frame, page, id, node);
    }
    if (is<PatternCheck<Use>>(node)) {
        return writePatternCheck(frame, page, id, node);
    }
    if (is<Store<Use>>(node)) {
        return writeStore(frame, page, id, node);
    }
    if (is<Update<Use>>(node)) {
        return writeUpdate(frame, page, id, node);
    }
    if (is<Split<Use>>(node)) {
        return writeSplit(frame, page, id, node);
    }
    if (is<Branch<Use>>(node)) {
        return writeBranch(frame, page, id, node);
    }
    if (is<Choose<Use>>(node)) {
        return writeChoose(frame, page, id, node);
    }
    if (is<Loop<Use>>(node)) {
        return writeLoop(frame, page, id, node);
    }
    if (is<Traversal<Use, Suspension, ItemDelivery>>(node)) {
        return writeTraversal(frame, page, id, node);
    }
    if (is<Protected>(node)) {
        return writeProtected(frame, page, id, node);
    }
    if (is<ReturnValue<Use>>(node)) {
        return writeReturnValue(frame, page, id, node);
    }
    if (is<ThrowValue<Use>>(node)) {
        return writeThrowValue(frame, page, id, node);
    }
    if (is<BreakLoop>(node)) {
        return writeBreakLoop(frame, page, id, node);
    }
    if (is<ContinueLoop>(node)) {
        return writeContinueLoop(frame, page, id, node);
    }
    if (is<CloseBody>(node)) {
        return writeCloseBody(frame, page, id, node);
    }
    return writeOffer(frame, page, id, node);
}

function writeSequence(frame: mut<Frame>, page: Source, id: StatementRef, node: Sequence): void {
    const region = rowAt(page.cleanup.regions, node.scope.position);
    finishScope(frame, region);
    point(frame, page, node.enter);
    const first = chainStart(frame, page, node);
    for (let i: uint32 = 0; i < first; i += 1) {
        writeStatement(frame, page, rowAt(node.children, i));
    }
    if (first < rowCount(node.children)) {
        writeChain(frame, page, node, first);
    } else {
        point(frame, page, node.fallthrough);
    }
}

function writeEvaluate(frame: mut<Frame>, page: Source, id: StatementRef, node: Evaluate<Use>): void {
    const result = writeUse(frame, page, node.value);
    if (result !== null) {
        frame.statement(new EvaluateValue(result));
    }
}

function writeDeclare(frame: mut<Frame>, page: Source, id: StatementRef, node: Declare<Use>): void {
    const initial: borrow<Use | null> = node.initial;
    if (initial !== null && initial.save === null) {
        const home = rowAt(frame.storage, node.binding.position);
        const binding = page.body.binding(node.binding);
        if (
            binding.storage.directCallOnly &&
            !binding.storage.conditional &&
            !home.explicitEnd &&
            home.field === null
        ) {
            const source = page.body.expression(initial.expression);
            const fn: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.kind;
            if (is<FunctionValue<Use>>(fn) && rowCount(fn.captures) > 0) {
                const target = fn.functionId;
                if (is<Id<ClosureKey>>(target)) {
                    frame.bindDirect(node.binding, initial.expression, target);
                }
            }
        }
    }
    const value = initial === null ? null : writeUse(frame, page, initial);
    const name = frame.name(node.binding);
    const parameter = new Parameter(name, frame.type(node.binding));
    if (frame.tree.bindings.at(name).manual) {
        frame.statement(new Storage(parameter, false));
        if (value !== null) {
            frame.statement(new Assign(name, value));
        }
    } else if (value !== null) {
        frame.statement(new Hold(name, value));
    } else {
        frame.statement(new Local(parameter));
    }
    point(frame, page, node.complete);
}

function writeDestructure(frame: mut<Frame>, page: Source, id: StatementRef, node: Destructure<Use>): void {
    const source = operand(frame, page, node.source);
    const type = page.body.expression(node.source.expression).type;
    const fixed = page.program.types.kind(type).same(kindArray);
    const dynamic = page.program.types.kind(type).same(kindList);
    const count = node.count;
    const skipped = node.skipped;
    const length = count === null ? null : frame.name(count);
    const omitted = skipped === null ? null : frame.name(skipped);
    if (dynamic && count !== null) {
        const param = new Parameter(frame.name(count), frame.type(count));
        frame.statement(new Local(param));
    }
    if (skipped !== null) {
        const param = new Parameter(frame.name(skipped), frame.type(skipped));
        frame.statement(new Local(param));
    }
    let named = new IdList<Destination>();
    let gap: uint32 = 0;
    let rest: Remainder | null = null;
    let structure: string | null = null;
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        const binding = part.binding;
        if (dynamic && binding !== null) {
            const param = new Parameter(frame.name(binding), frame.type(binding));
            frame.statement(new Local(param));
        }
        const key: borrow<Use | null> = part.selector;
        const index = key === null ? null : operand(frame, page, key);
        if (part.rest) {
            const tail = binding === null ? null : frame.name(binding);
            rest = new Remainder(length, omitted, tail, fixed, gap);
        } else if (binding === null) {
            gap += 1;
        } else {
            const position = fixed || dynamic ? null : part.field;
            const field = position === null ? "" : fieldPath(page.program, page.layout.fields, type, position);
            if (position !== null) {
                structure = page.layout.structs.path(type);
            }
            const home = frame.name(binding);
            named.append(frame.tree.destinations.add(new Destination(gap, home, index, field)));
            gap = 0;
        }
        point(frame, page, part.acquire);
    }
    const targets = frame.tree.destinations.run(named);
    const pattern = dynamic || skipped !== null ? null : new BindingPattern(structure, true);
    if (fixed && rest === null) {
        rest = new Remainder(length, omitted, null, true, gap);
    }
    if (dynamic && rest === null) {
        rest = new Remainder(length, omitted, null, false, gap);
    }
    const width = rest !== null && rest.tail !== null ? rowCount(node.parts) - 1 : rowCount(node.parts);
    frame.statement(new Decompose(source, targets, rest, width, pattern));
    point(frame, page, node.complete);
}

function writePatternCheck(frame: mut<Frame>, page: Source, id: StatementRef, node: PatternCheck<Use>): void {
    const limit = operand(frame, page, node.limit);
    const event = eventAt(page.body, node.check);
    const check: borrow<Fault | BoundCheck | null> = event.check;
    const proven =
        is<BoundCheck>(check) && (is<Proven>(check.policy) || (is<TestOnly>(check.policy) && !page.layout.test));
    const outcome: borrow<Outcome | null> = outcomesAt(event, frame.context).failed;
    if (!proven && is<Path>(outcome)) {
        frame.begin();
        depart(frame, page, outcome.transfer, null, null);
        const failed = frame.end();
        frame.statement(new IndexGuard(limit, node.index, failed, placeText(page.program, event.site)));
    }
    const delivered = node.delivery;
    if (delivered !== null) {
        const target = frame.name(delivered.binding);
        const staged = frame.local(delivered.staged);
        frame.statement(new Hold(target, staged));
        point(frame, page, delivered.acquire);
    }
}

function writeStore(frame: mut<Frame>, page: Source, id: StatementRef, node: Store<Use>): void {
    const place = operand(frame, page, node.place);
    const condition = node.condition;
    if (condition === null) {
        testStore(frame, page, node, place);
        return;
    }
    point(frame, page, condition.old);
    const old = condition.presence ? frame.expression(new Matches(place, true)) : place;
    const test = condition.when ? old : frame.expression(new Negated(old));
    frame.begin();
    testStore(frame, page, node, place);
    const yes = frame.end();
    const no = empty(frame);
    frame.statement(new If(test, yes, no));
}

function writeUpdate(frame: mut<Frame>, page: Source, id: StatementRef, node: Update<Use>): void {
    const place = operand(frame, page, node.place);
    point(frame, page, node.old);
    const saved = node.saved;
    const old = saved === null ? place : save(frame, saved, place);
    const right = operand(frame, page, node.right);
    const event = eventAt(page.body, node.compute);
    const op = arithmetic(node.operation);
    const value =
        event.check !== null
            ? checked(frame.tree, node.operation, old, right, placeText(page.program, event.site))
            : op === null
              ? null
              : frame.expression(new Binary(old, op, right));
    if (value === null) {
        throw new Error("Missing Rust arithmetic operation");
    }
    replace(frame, page, node, place, value);
}

function writeSplit(frame: mut<Frame>, page: Source, id: StatementRef, node: Split<Use>): void {
    const source = operand(frame, page, node.source);
    const at = operand(frame, page, node.at);
    point(frame, page, node.begin);
    const bisect = new Bisect(source, at, frame.name(node.left), frame.name(node.right), node.mode.mutable());
    frame.statement(bisect);
    point(frame, page, node.end);
}

function writeBranch(frame: mut<Frame>, page: Source, id: StatementRef, node: Branch<Use>): void {
    const test = operand(frame, page, node.test);
    const yes = block(frame, page, node.yes);
    const no = block(frame, page, node.no);
    frame.statement(new If(test, yes, no));
}

function writeChoose(frame: mut<Frame>, page: Source, id: StatementRef, node: Choose<Use>): void {
    const miss = node.miss;
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        if (miss !== null && arm.body.position === miss.position && rowCount(arm.keys) === 0) {
            continue;
        }
        if (arm.guard !== null || arm.constants === null) {
            const saved = operand(frame, page, node.subject);
            selectionArm(frame, page, saved, node, 0);
            return;
        }
    }
    const subject = writeExpression(frame, page, node.subject.expression);
    if (subject === null) {
        throw new Error("Missing Rust switch subject");
    }
    applyChanges(frame, eventAt(page.body, node.subject.observe).changes);
    if (node.subject.observe.phase !== node.subject.handoff.phase) {
        applyChanges(frame, eventAt(page.body, node.subject.handoff).changes);
    }
    const forms = new Forms(page.program, page.layout);
    let arms = new IdList<MatchArm>();
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        if (miss !== null && arm.body.position === miss.position && rowCount(arm.keys) === 0) {
            continue;
        }
        const constants: borrow<List<ConstantId> | null> = arm.constants;
        if (constants === null) {
            throw new Error("Missing constant pattern");
        }
        let keys = new IdList<Expression>();
        for (let j: uint32 = 0; j < rowCount(constants); j += 1) {
            const key = constant(frame.tree, forms, rowAt(constants, j));
            if (key === null) {
                throw new Error("Missing Rust pattern representation");
            }
            keys.append(key);
        }
        const body = block(frame, page, arm.body);
        const alternatives = frame.tree.expressions.run(keys);
        arms.append(frame.tree.arms.add(new MatchArm(alternatives, body)));
    }
    const other = block(frame, page, node.miss);
    const choice = new Match(subject, frame.tree.arms.run(arms), other);
    frame.statement(choice);
}

function writeLoop(frame: mut<Frame>, page: Source, id: StatementRef, node: Loop<Use>): void {
    const initial = node.initial;
    if (initial !== null) {
        writeStatement(frame, page, initial);
    }
    const label = id.position;
    frame.openLoop(label, node.step === null && !node.testAfterBody);
    const condition: borrow<Use | null> = node.test;
    frame.begin();
    const test = condition === null || node.testAfterBody ? null : operand(frame, page, condition);
    const prepare = frame.end();
    const body = block(frame, page, node.body);
    frame.begin();
    const step = node.step;
    if (step !== null) {
        writeStatement(frame, page, step);
    }
    if (condition !== null && node.testAfterBody) {
        const value = operand(frame, page, condition);
        const inverted = frame.expression(new Negated(value));
        frame.begin();
        frame.statement(exitLoop(label));
        const yes = frame.end();
        const no = empty(frame);
        frame.statement(new If(inverted, yes, no));
    }
    const next = frame.end();
    const head = frame.closeLoop(label, prepare, test);
    frame.statement(new Repeat(label, body, next, null, head));
}

function writeTraversal(
    frame: mut<Frame>,
    page: Source,
    id: StatementRef,
    node: Traversal<Use, Suspension, ItemDelivery>,
): void {
    const source = operand(frame, page, node.source);
    let cursor: Id<Binding> | null = null;
    if (is<Producer>(node.protocol)) {
        cursor = frame.fresh();
        const wrapped = frame.expression(new Optional(source));
        frame.statement(new Hold(cursor, wrapped));
    }
    frame.openLoop(id.position, true);
    frame.begin();
    const scan = request(frame, page, node, new TraversalInput(id.position, source, cursor));
    const item = frame.local(node.item);
    deliver(frame, page, node, item);
    writeStatement(frame, page, node.body);
    const body = frame.end();
    const none = empty(frame);
    const head = frame.closeLoop(id.position, none, null);
    frame.statement(new Repeat(id.position, body, none, scan, head));
    close(frame, page, node);
}

function writeProtected(frame: mut<Frame>, page: Source, id: StatementRef, node: Protected): void {
    const finalizer = node.finalizer;
    if (finalizer === null) {
        protectedBody(frame, page, node);
        point(frame, page, node.after);
        return;
    }
    const start = rowCount(frame.routes);
    frame.begin();
    protectedBody(frame, page, node);
    const body = frame.end();
    const cleanup = block(frame, page, finalizer);
    let routes = new IdList<Statement>();
    let carries = false;
    for (let i: uint32 = start; i < rowCount(frame.routes); i += 1) {
        const route = rowAt(frame.routes, i);
        if (route.label !== finalizer.position) {
            continue;
        }
        routes.append(route.resume);
        if (route.carries) {
            carries = true;
        }
    }
    if (routes.count() === 0) {
        frame.statement(new Group(body));
        frame.statement(new Group(cleanup));
    } else {
        frame.statement(new Finalized(finalizer.position, body, cleanup, carries));
        if (!completes(frame, page, finalizer)) {
            return;
        }
        const arms = frame.tree.block(routes);
        frame.statement(new Cases(finalizer.position, arms));
    }
    point(frame, page, node.after);
}

function writeReturnValue(frame: mut<Frame>, page: Source, id: StatementRef, node: ReturnValue<Use>): void {
    const input: borrow<Use | null> = node.value;
    const form = page.body.form;
    const value =
        input !== null
            ? operand(frame, page, input)
            : is<ConstructorBody>(form)
              ? completeReceiver(frame, page, form.receiver)
              : null;
    if (input !== null && value !== null) {
        const result = page.body.signature.result.type;
        const arm = optionalPayload(page.program, result);
        if (arm !== null && arm.same(page.body.expression(input.expression).type)) {
            const wrapped = pack(frame.tree, new Forms(page.program, page.layout), result, arm, value);
            leave(frame, page, id, wrapped);
            return;
        }
    }
    leave(frame, page, id, value);
}

function writeThrowValue(frame: mut<Frame>, page: Source, id: StatementRef, node: ThrowValue<Use>): void {
    const value = operand(frame, page, node.error);
    frame.statement(new ErrorValue(value));
    leave(frame, page, id, null);
}

function writeBreakLoop(frame: mut<Frame>, page: Source, id: StatementRef, node: BreakLoop): void {
    leave(frame, page, id, null);
}

function writeContinueLoop(frame: mut<Frame>, page: Source, id: StatementRef, node: ContinueLoop): void {
    leave(frame, page, id, null);
}

function writeCloseBody(frame: mut<Frame>, page: Source, id: StatementRef, node: CloseBody): void {
    const form = page.body.form;
    const value = is<ConstructorBody>(form) ? completeReceiver(frame, page, form.receiver) : null;
    leave(frame, page, id, value);
}

function writeOffer(frame: mut<Frame>, page: Source, id: StatementRef, node: Offer<Use, Suspension>): void {
    const value = operand(frame, page, node.value);
    const wait: borrow<Suspension> = node.waiting;
    for (let i: uint32 = 0; i < rowCount(wait.cases); i += 1) {
        const active = rowAt(wait.cases, i);
        if (active.context !== frame.context) {
            continue;
        }
        const closing = suspend(frame, page, wait, active);
        const policy = page.layout.releasePolicy(page.body.expression(node.value.expression).type);
        const suspension = new YieldValue(value, policy, closing);
        frame.statement(suspension);
        return;
    }
}

function block(frame: mut<Frame>, page: Source, id: StatementRef | null): Block {
    frame.begin();
    if (id !== null) {
        writeStatement(frame, page, id);
    }
    return frame.end();
}
function point(frame: mut<Frame>, page: Source, at: Point): void {
    const event = eventAt(page.body, at);
    if (!event.reachable) {
        return;
    }
    applyChanges(frame, event.changes);
    const answers = outcomesAt(event, frame.context);
    const outcome: borrow<Outcome | null> = answers.completed;
    const left: borrow<Outcome | null> = answers.left;
    if (is<Path>(outcome)) {
        depart(frame, page, outcome.transfer, null, null);
    } else if (is<Path>(left)) {
        depart(frame, page, left.transfer, null, null);
    }
}
function returnsCall(frame: Frame, page: Source, id: StatementRef): boolean {
    if (!page.body.signature.fails || is<SequenceBody | AsyncSequence | Task>(page.body.form)) {
        return false;
    }
    const statement: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(id).kind;
    if (!is<ReturnValue<Use>>(statement)) {
        return false;
    }
    const input: borrow<Use | null> = statement.value;
    if (input === null || input.save !== null) {
        return false;
    }
    const source = page.body.expression(input.expression);
    const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.kind;
    if (!is<Call<Use, Invocation>>(call) || !call.target.fails || !source.type.same(page.body.signature.result.type)) {
        return false;
    }
    const event = eventAt(page.body, call.invoke);
    const failed: borrow<Outcome | null> = outcomesAt(event, frame.context).failed;
    return is<Path>(failed) && is<Raise>(failed.transfer.pending.reason) && directFinish(page, failed.transfer);
}

function leave(frame: mut<Frame>, page: Source, id: StatementRef, value: ExpressionId | null): void {
    const events: borrow<List<SharedEvent>> = page.body.statement(id).events;
    for (let i: uint32 = 0; i < rowCount(events); i += 1) {
        const event = rowAt(events, i);
        if (!event.reachable) {
            continue;
        }
        const answers = outcomesAt(event, frame.context);
        const exit: borrow<Outcome | null> = answers.left;
        if (is<Path>(exit)) {
            if (value !== null && directFinish(page, exit.transfer) && returnsCall(frame, page, id)) {
                let result = new NativeReturn(value, false, false);
                result.direct = true;
                frame.statement(result);
                return;
            }
            depart(frame, page, exit.transfer, value, null);
            return;
        }
    }
}
function empty(frame: mut<Frame>): Block {
    frame.begin();
    return frame.end();
}
function testStore(frame: mut<Frame>, page: Source, node: Store<Use>, place: ExpressionId): void {
    const value = operand(frame, page, node.value);
    replace(frame, page, node, place, value);
}
function selectionArm(frame: mut<Frame>, page: Source, subject: ExpressionId, node: Choose<Use>, index: uint32): void {
    if (index === rowCount(node.arms)) {
        const miss = node.miss;
        if (miss !== null) {
            writeStatement(frame, page, miss);
        }
        return;
    }
    const arm = rowAt(node.arms, index);
    const miss = node.miss;
    if (miss !== null && arm.body.position === miss.position && rowCount(arm.keys) === 0) {
        return selectionArm(frame, page, subject, node, index + 1);
    }
    let test = frame.expression(new Truth(false));
    for (let i: uint32 = 0; i < rowCount(arm.keys); i += 1) {
        frame.begin();
        const compare = operand(frame, page, rowAt(arm.keys, i));
        const prefix = frame.end();
        const next = prefix.count === 0 ? compare : frame.expression(new TailValue(prefix, compare));
        const yes = frame.expression(new Truth(true));
        test = i === 0 ? next : frame.expression(new IfValue(test, yes, next));
    }
    const guard: borrow<Use | null> = arm.guard;
    if (guard !== null) {
        frame.begin();
        const condition = operand(frame, page, guard);
        const prepared = frame.end();
        const value = frame.expression(new TailValue(prepared, condition));
        const no = frame.expression(new Truth(false));
        test = frame.expression(new IfValue(test, value, no));
    }
    const yes = block(frame, page, arm.body);
    frame.begin();
    selectionArm(frame, page, subject, node, index + 1);
    const no = frame.end();
    frame.statement(new If(test, yes, no));
}
function protectedBody(frame: mut<Frame>, page: Source, node: Protected): void {
    const handler = node.handler;
    if (handler === null) {
        writeStatement(frame, page, node.body);
        return;
    }
    const error = handler.error;
    const name = error === null ? frame.handler(handler.body.position) : frame.name(error);
    const type = error === null ? new Type("tsonic_runtime::Failure", null, null, null) : frame.type(error);
    frame.statement(new Local(new Parameter(name, type)));
    const body = block(frame, page, node.body);
    const caught = block(frame, page, handler.body);
    const fallsThrough = completes(frame, page, node.body);
    frame.statement(new Handled(name, body, caught, fallsThrough));
}

function completes(frame: Frame, page: Source, id: StatementRef): boolean {
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(id).kind;
    if (!is<Sequence>(node)) {
        return true;
    }
    const event = eventAt(page.body, node.fallthrough);
    if (!event.reachable) {
        return false;
    }
    const normal: borrow<Outcome | null> = outcomesAt(event, frame.context).completed;
    return is<ContinueHere>(normal) || (is<Path>(normal) && is<Point>(normal.transfer.arrival));
}
