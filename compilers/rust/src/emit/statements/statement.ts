import { nativeFlow, written, writtenExit } from "../frame/events.js";
import { signalCompleted, signalLeft, signalFailed } from "@program/targets/control/bodies";
import { nullable } from "../../layout/union.js";
import { Literal as NativeLiteral } from "../../tree/literal.js";
import { samePoint } from "@core/bodies/structure";
import { opShiftRightUnsigned } from "@syntax/tokens/operators";
import { logicalRight } from "../values/number.js";
import { proceed, continues } from "../statements/exits.js";
import type { ExpressionKind } from "@core/bodies/expressions";
import type { Invocation } from "@program/targets/control/bodies";
import { pointer } from "../../layout/loan.js";
import { Address, Cloned, Filled, Vector, FunctionValue as NativeFunction } from "../../tree/expression.js";
import { split } from "../operations/list.js";
import { deliverUnion } from "../values/union.js";
import type { ClosureKey } from "@core/storage/key";
import { rawCall } from "../expressions/calls.js";
import { CaughtValue, Return as NativeReturn } from "../../tree/statement.js";
import { Raise, CatchAt, FinalizeAt, Finish, ReturnResult } from "@program/targets/control/events";
import { Task, SequenceBody, AsyncSequence } from "@program/targets/control/bodies";
import { Call, FunctionValue, Read, Literal, Wait } from "@core/bodies/expressions";
import { Id } from "@base/identity/id";
import type { Source } from "../frame/source.js";
import type { borrow } from "@platform/core";
import type { StatementKind } from "@core/bodies/statements";
import type { Fault } from "@types/domains/operators";
import type { Outcome, Departure } from "@program/targets/control/events";
import type { List } from "@platform/list";
import type { Event as SharedEvent } from "@program/targets/control/events";
import { type uint32, is, Error } from "@platform/core";
import { rowCount, rowAt } from "@platform/list";
import { IdList } from "@base/identity/list";
import { Path, ContinueHere, Impossible, BoundCheck, Proven, TestOnly } from "@program/targets/control/events";
import { ConstructorBody } from "@program/targets/control/bodies";
import { Producer } from "@core/bodies/statements";
import { Point } from "@core/bodies/structure";
import { kindArray, kindList, kindNever, kindString, kindUnion, kindVoid } from "@types/domains/domains";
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
    Resume,
    Cases,
    Group,
    Decompose,
    Destination,
    Remainder,
    BindingPattern,
    ErrorValue,
    Offer as YieldValue,
    IndexGuard,
    exitLoop,
    type Statement,
} from "../../tree/statement.js";
import { Negated, Truth, IfValue, TailValue, Binary, Optional, Method, Excluded } from "../../tree/expression.js";
import { Parameter } from "../../tree/type.js";

import { type Block } from "../../tree/block.js";
import { type Binding } from "../../tree/binding.js";
import { fieldPath } from "../../layout/packed.js";
import { type ExpressionId } from "../frame/frame.js";
import { contextIndex, eventAt, outcomesAt } from "../frame/events.js";
import { placeText } from "../frame/link.js";
import { writeUse, writeExpression, operand } from "../expressions/expression.js";
import { assembleReceiver } from "../expressions/construction.js";
import { arithmetic, checked } from "../values/number.js";
import { enterCleanup, enterRegion } from "../cleanup/entries.js";
import { suspend, terminalAwait } from "../suspension/resume.js";
import { save, ownerValue } from "../expressions/places.js";
import { replace } from "./stores.js";
import { TraversalInput, request, deliver, close } from "./iteration.js";
import { inlineInput, depart, chainStart, writeChain, directFinish, unchanged } from "./exits.js";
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
import { StatementRef } from "@core/bodies/structure";
import type { ImplicitlyCopyable, mut } from "@platform/core";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";

export function writeStatement(frame: mut<Frame>, page: Source, id: StatementRef): void {
    if (!page.body.statement(id).reachable) {
        return;
    }
    dispatch(frame, page, id);
    nativeFlow(frame, page, page.body.statement(id).events);
}

function dispatch(frame: mut<Frame>, page: Source, id: StatementRef): void {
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
    if (region !== null && region.enter !== null) {
        enterRegion(frame, region);
    }
    point(frame, page, node.enter);
    const first = chainStart(frame, page, node);
    for (let i: uint32 = 0; i < first; i += 1) {
        if (i + 2 === rowCount(node.children) && terminalAwait(frame, page, node)) {
            return;
        }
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
    const child = page.body.expression(node.value.expression);
    if (is<Wait<Use, Suspension>>(child.kind) && page.program.types.kind(child.type).same(kindVoid)) {
        return;
    }
    if (result !== null) {
        frame.statement(new EvaluateValue(result));
    }
}

function writeDeclare(frame: mut<Frame>, page: Source, id: StatementRef, node: Declare<Use>): void {
    const initial: borrow<Use | null> = node.initial;
    if (initial !== null) {
        const binding = page.body.binding(node.binding);
        if (binding.storage.directCallOnly) {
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
    const given = initial === null ? null : writeUse(frame, page, initial);
    const value =
        given === null || initial === null
            ? null
            : deliverUnion(frame, page, initial, given, page.body.binding(node.binding).type);
    const name = frame.name(node.binding);
    if (frame.tree.bindings.at(name).manual) {
        const parameter = new Parameter(name, frame.type(page, node.binding));
        frame.statement(new Storage(parameter, false));
        if (value !== null) {
            let assignment = new Assign(name, value);
            assignment.authored = true;
            frame.statement(assignment);
        }
    } else if (value !== null) {
        const source = frame.tree.expressions.at(value);
        const empty = is<Vector>(source) && source.elements.count === 0;
        const pointer = is<NativeFunction>(source) && source.form.pointer;
        if (empty || is<Filled>(source) || pointer) {
            const parameter = new Parameter(name, frame.type(page, node.binding));
            let declaration = new Local(parameter);
            declaration.authored = true;
            frame.statement(declaration);
            let assignment = new Assign(name, value);
            assignment.authored = true;
            frame.statement(assignment);
        } else {
            let assignment = new Hold(name, value);
            assignment.authored = true;
            frame.statement(assignment);
        }
    } else {
        const parameter = new Parameter(name, frame.type(page, node.binding));
        let declaration = new Local(parameter);
        declaration.authored = true;
        frame.statement(declaration);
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
        const param = new Parameter(frame.name(count), frame.type(page, count));
        frame.statement(new Local(param));
    }
    if (skipped !== null) {
        const param = new Parameter(frame.name(skipped), frame.type(page, skipped));
        frame.statement(new Local(param));
    }
    let named = new IdList<Destination>();
    let gap: uint32 = 0;
    let rest: Remainder | null = null;
    let structure: string | null = null;
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        const binding = part.binding;
        if (binding !== null && eventAt(page.body, part.acquire).priorWrite) {
            const name = frame.name(binding);
            frame.tree.markWrite(name);
        }
        if (dynamic && binding !== null) {
            const param = new Parameter(frame.name(binding), frame.type(page, binding));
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
            let target = new Destination(gap, home, index, field);
            if (dynamic) {
                const slot = page.body.binding(binding).type;
                const item = page.program.types.argument(type, 0);
                target.optional = page.program.types.kind(slot).same(kindUnion) && nullable(page.program, slot);
                target.flatten = target.optional && item.same(slot);
            }
            named.append(frame.tree.destinations.add(target));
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
    const outcome: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).failed;
    if (!proven && is<Path>(outcome)) {
        frame.begin();
        depart(frame, page, outcome.transfer, null, null);
        const failed = frame.end();
        frame.statement(new IndexGuard(limit, node.index, failed, placeText(page.program, event.site)));
    }
    const delivered = node.delivery;
    if (delivered !== null) {
        const target = frame.name(delivered.binding);
        if (eventAt(page.body, delivered.acquire).priorWrite) {
            frame.tree.markWrite(target);
        }
        const staged = frame.local(delivered.staged);
        const source = page.body.binding(delivered.staged).type;
        const destination = page.body.binding(delivered.binding).type;
        const value = source.same(destination) ? staged : frame.expression(new Method(staged, "unwrap"));
        let handoff = new Hold(target, value);
        handoff.authored = true;
        frame.statement(handoff);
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
    const old = condition.presence ? frame.expression(new Method(place, "is_some")) : place;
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
            : node.operation.operator.same(opShiftRightUnsigned)
              ? logicalRight(frame.tree, node.operation, old, right)
              : op === null
                ? null
                : frame.expression(new Binary(old, op, right));
    if (value === null) {
        throw new Error("Missing Rust arithmetic operation");
    }
    const answers = outcomesAt(page.body, event, frame.context);
    written(frame, page, event, signalFailed, answers.failed);
    replace(frame, page, node, place, value);
}

function writeSplit(frame: mut<Frame>, page: Source, id: StatementRef, node: Split<Use>): void {
    const source = operand(frame, page, node.source);
    const at = operand(frame, page, node.at);
    const pair = split(frame, page, node, source, at);
    frame.statement(pair);
    point(frame, page, node.begin);
    point(frame, page, node.end);
}

function writeBranch(frame: mut<Frame>, page: Source, id: StatementRef, node: Branch<Use>): void {
    const test = operand(frame, page, node.test);
    const incoming = frame.assembled;
    const yes = block(frame, page, node.yes);
    const afterYes = frame.assembled;
    frame.assembled = incoming;
    const no = block(frame, page, node.no);
    if (node.no !== null && !completes(frame, page, node.no)) {
        frame.assembled = afterYes;
    }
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
            operand(frame, page, node.subject);
            selectionArm(frame, page, node, 0);
            return;
        }
    }
    const subject = writeExpression(frame, page, node.subject);
    if (subject === null) {
        throw new Error("Missing Rust switch subject");
    }
    proceed(frame, page, node.subject.observe);
    if (node.subject.observe.phase !== node.subject.handoff.phase) {
        proceed(frame, page, node.subject.handoff);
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
    const type = page.body.expression(node.subject.expression).type;
    const value = page.program.types.kind(type).same(kindString)
        ? frame.expression(new Method(subject, "as_str"))
        : subject;
    const choice = new Match(value, frame.tree.arms.run(arms), other);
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
    const literal = test === null ? null : frame.tree.expressions.at(test);
    const always =
        prepare.count === 0 && is<NativeLiteral>(literal) && literal.type.name === "bool" && literal.bits.word3 !== 0;
    const head = frame.closeLoop(label, prepare, always ? null : test);
    frame.statement(new Repeat(label, body, next, null, head));
    writtenExit(frame, page, page.body.statement(id).events);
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
    deliver(frame, page, node);
    writeStatement(frame, page, node.body);
    const body = frame.end();
    const none = empty(frame);
    const head = frame.closeLoop(id.position, none, null);
    frame.statement(new Repeat(id.position, body, none, scan, head));
    close(frame, page, node);
    writtenExit(frame, page, page.body.statement(id).events);
}

function writeProtected(frame: mut<Frame>, page: Source, id: StatementRef, node: Protected): void {
    const finalizer = node.finalizer;
    if (finalizer === null) {
        protectedBody(frame, page, node);
        point(frame, page, node.after);
        return;
    }
    const finish = finalizerExit(page, finalizer);
    const split = finish.resumesWaiting && rowCount(page.cleanup.nativeGroups(finish)) > 1;
    const native =
        finish.resumesWaiting &&
        !split &&
        !node.leavesFinalizer &&
        !is<ConstructorBody | Task | SequenceBody | AsyncSequence>(page.body.form);
    if (native && caughtReturn(frame, page, node, finalizer)) {
        return;
    }
    const start = rowCount(frame.routes);
    frame.begin();
    protectedBody(frame, page, node);
    const body = frame.end();
    const limit = rowCount(frame.routes);
    let forward = native && page.body.signature.fails;
    let active: FinalizeAt | null = null;
    let carries = false;
    for (let i: uint32 = start; i < limit; i += 1) {
        const route = rowAt(frame.routes, i);
        if (route.entry.body.position !== finalizer.position) {
            continue;
        }
        if (active === null) {
            active = route.entry;
        }
        if (route.resume.payload !== null) {
            carries = true;
        }
        const after = route.after;
        if (!route.raises && (after === null || !samePoint(after, node.after))) {
            forward = false;
        }
    }
    if (active === null) {
        frame.statement(new Group(body));
        point(frame, page, node.after);
        return;
    }
    const outer = frame.context;
    const earlier = frame.usesPending;
    const inside = frame.insideFinalizer;
    frame.context = active;
    frame.usesPending = false;
    frame.insideFinalizer = true;
    const cleanup = block(frame, page, finalizer);
    const resume = completes(frame, page, finalizer);
    if (frame.usesPending) {
        forward = false;
    }
    frame.usesPending = earlier;
    frame.insideFinalizer = inside;
    frame.context = outer;
    let wrapped = new Finalized(finalizer.position, body, cleanup, carries);
    wrapped.forward = forward;
    frame.statement(wrapped);
    if (!resume) {
        return;
    }
    if (!forward) {
        let routes = new IdList<Statement>();
        for (let i: uint32 = start; i < limit; i += 1) {
            const route = rowAt(frame.routes, i);
            const entry = route.entry;
            if (entry.body.position !== finalizer.position) {
                continue;
            }
            const arm = route.resume;
            if (split) {
                frame.context = entry;
                frame.begin();
                residual(frame, page, finish);
                frame.context = outer;
                frame.statement(new Group(arm.body));
                const tail = frame.end();
                routes.append(frame.tree.addStatement(new Resume(arm.number, tail, arm.error, arm.payload), false));
            } else {
                routes.append(frame.tree.addStatement(arm, false));
            }
        }
        const arms = frame.tree.block(routes);
        frame.statement(new Cases(finalizer.position, arms));
    }
    point(frame, page, node.after);
}

function finalizerExit(page: Source, finalizer: StatementRef): borrow<SharedEvent, page> {
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(finalizer).kind;
    if (!is<Sequence>(node)) {
        throw new Error("Expected a selected finalizer sequence");
    }
    return eventAt(page.body, node.fallthrough);
}

// The labelled block already owns the continuation. Run only the work that
// remains on the checked completion, never the continuation a second time.
function residual(frame: mut<Frame>, page: Source, event: SharedEvent): void {
    const outcome: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).completed;
    written(frame, page, event, signalCompleted, outcome);
    if (is<Path>(outcome)) {
        enterCleanup(frame, page, outcome.transfer, null);
    }
}

class FinalizedReturn implements ImplicitlyCopyable {
    readonly site: StatementRef;
    readonly entry: FinalizeAt;

    constructor(site: StatementRef, entry: FinalizeAt) {
        this.site = site;
        this.entry = entry;
    }
}

// The two return sites may use a single Rust value only when they have
// the same result representation and the same finalizer and destination.
function throughFinalizer(
    frame: Frame,
    page: Source,
    body: StatementRef,
    finalizer: StatementRef,
): FinalizedReturn | null {
    const sequence: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(body).kind;
    if (
        !is<Sequence>(sequence) ||
        rowCount(sequence.children) !== 1 ||
        !continues(frame, page, eventAt(page.body, sequence.enter))
    ) {
        return null;
    }
    const region = rowAt(page.cleanup.regions, sequence.scope.position);
    if (region !== null && rowCount(region.initial) !== 0) {
        return null;
    }
    const site = rowAt(sequence.children, 0);
    const statement = page.body.statement(site);
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = statement.kind;
    if (!is<ReturnValue<Use>>(node)) {
        return null;
    }
    const use: borrow<Use | null> = node.value;
    if (
        use === null ||
        use.save !== null ||
        !page.body.expression(use.expression).type.same(page.body.signature.result.type) ||
        !continues(frame, page, eventAt(page.body, use.observe)) ||
        !continues(frame, page, eventAt(page.body, use.handoff))
    ) {
        return null;
    }
    for (let i: uint32 = 0; i < rowCount(statement.events); i += 1) {
        const event = rowAt(statement.events, i);
        if (!event.reachable) {
            continue;
        }
        if (!continues(frame, page, event)) {
            return null;
        }
        const left: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).left;
        if (is<Path>(left)) {
            const exit: borrow<Departure> = left.transfer;
            const arrival = exit.arrival;
            if (
                is<ReturnResult>(exit.pending.reason) &&
                is<FinalizeAt>(arrival) &&
                arrival.body.position === finalizer.position &&
                rowCount(exit.continuation) === 1 &&
                is<Finish>(rowAt(exit.continuation, 0)) &&
                unchanged(page, exit)
            ) {
                return new FinalizedReturn(site, arrival);
            }
            return null;
        }
    }
    return null;
}

function caughtReturn(frame: mut<Frame>, page: Source, node: Protected, finalizer: StatementRef): boolean {
    const handler = node.handler;
    if (handler === null || !page.body.statement(handler.body).reachable) {
        return false;
    }
    const first = throughFinalizer(frame, page, node.body, finalizer);
    const second = throughFinalizer(frame, page, handler.body, finalizer);
    if (first === null || second === null) {
        return false;
    }
    const tried: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(first.site).kind;
    const caught: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(second.site).kind;
    if (!is<ReturnValue<Use>>(tried) || !is<ReturnValue<Use>>(caught)) {
        return false;
    }
    const value: borrow<Use | null> = tried.value;
    const other: borrow<Use | null> = caught.value;
    if (value === null || other === null) {
        return false;
    }
    const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(value.expression).kind;
    const fallback: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(other.expression).kind;
    if (!is<Call<Use, Invocation>>(call) || !call.target.fails || !is<Literal | Read>(fallback)) {
        return false;
    }
    const invoke = eventAt(page.body, call.invoke);
    const failed: borrow<Outcome | null> = outcomesAt(page.body, invoke, frame.context).failed;
    if (
        !is<Path>(failed) ||
        !is<Raise>(failed.transfer.pending.reason) ||
        !continues(frame, page, invoke) ||
        rowCount(failed.transfer.continuation) !== 0 ||
        !unchanged(page, failed.transfer)
    ) {
        return false;
    }
    const arrival = failed.transfer.arrival;
    if (!is<CatchAt>(arrival) || arrival.handler.position !== handler.body.position) {
        return false;
    }
    // A failing operand would depart before the native match could catch it.
    const callee: borrow<Use | null> = call.callee;
    const receiver: borrow<Use | null> = call.receiver;
    if (
        (callee !== null && !inlineInput(frame, page, callee)) ||
        (receiver !== null && !inlineInput(frame, page, receiver))
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(call.inputs); i += 1) {
        if (!inlineInput(frame, page, rowAt(call.inputs, i))) {
            return false;
        }
    }
    const attempted = rawCall(frame, page, call, false);
    if (attempted === null) {
        throw new Error("Missing fallible return value");
    }
    frame.begin();
    const alternative = operand(frame, page, other);
    const prefix = frame.end();
    const result = prefix.count === 0 ? alternative : frame.expression(new TailValue(prefix, alternative));
    const error = handler.error;
    const binding = error === null ? null : frame.name(error);
    const saved = frame.fresh();
    frame.statement(new CaughtValue(saved, attempted, binding, result));
    written(frame, page, invoke, signalFailed, failed);
    nativeFlow(frame, page, page.body.expression(value.expression).events);
    nativeFlow(frame, page, page.body.statement(node.body).events);
    nativeFlow(frame, page, page.body.statement(handler.body).events);
    nativeFlow(frame, page, page.body.statement(first.site).events);
    nativeFlow(frame, page, page.body.statement(second.site).events);
    writtenExit(frame, page, page.body.statement(first.site).events);
    writtenExit(frame, page, page.body.statement(second.site).events);
    const outer = frame.context;
    frame.context = first.entry;
    writeStatement(frame, page, finalizer);
    frame.context = outer;
    const returned = frame.tree.read(saved);
    frame.statement(new NativeReturn(returned, page.body.signature.fails, false));
    return true;
}

function writeReturnValue(frame: mut<Frame>, page: Source, id: StatementRef, node: ReturnValue<Use>): void {
    const input: borrow<Use | null> = node.value;
    const form = page.body.form;
    const value =
        input !== null
            ? operand(frame, page, input)
            : is<ConstructorBody>(form)
              ? ownerValue(frame, form.receiver, true, false)
              : null;
    if (input !== null && value !== null) {
        const output = page.body.signature.result.type;
        const target = is<Task>(form) ? page.program.types.argument(output, 0) : output;
        const delivered = deliverUnion(frame, page, input, value, target);
        leave(frame, page, id, delivered);
        return;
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
    const value = is<ConstructorBody>(form) ? ownerValue(frame, form.receiver, true, false) : null;
    leave(frame, page, id, value);
}

function writeOffer(frame: mut<Frame>, page: Source, id: StatementRef, node: Offer<Use, Suspension>): void {
    const value = operand(frame, page, node.value);
    const wait: borrow<Suspension> = node.waiting;
    for (let i: uint32 = 0; i < rowCount(wait.cases); i += 1) {
        const active = rowAt(wait.cases, i);
        if (active.context !== contextIndex(page.body, eventAt(page.body, wait.point), frame.context)) {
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
    if (event.resumesWaiting) {
        if (rowCount(page.cleanup.nativeGroups(event)) === 1) {
            residual(frame, page, event);
        }
        return;
    }
    const answers = outcomesAt(page.body, event, frame.context);
    if (answers.completesReceiver) {
        assembleReceiver(frame, page, answers.conditionalReceiver);
    }
    const outcome: borrow<Outcome | null> = answers.completed;
    const left: borrow<Outcome | null> = answers.left;
    written(frame, page, event, signalCompleted, outcome);
    written(frame, page, event, signalLeft, left);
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
    const failed: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).failed;
    return is<Path>(failed) && is<Raise>(failed.transfer.pending.reason) && directFinish(page, failed.transfer);
}

function leave(frame: mut<Frame>, page: Source, id: StatementRef, value: ExpressionId | null): void {
    const events: borrow<List<SharedEvent>> = page.body.statement(id).events;
    for (let i: uint32 = 0; i < rowCount(events); i += 1) {
        const event = rowAt(events, i);
        if (!event.reachable) {
            continue;
        }
        const answers = outcomesAt(page.body, event, frame.context);
        const exit: borrow<Outcome | null> = answers.left;
        written(frame, page, event, signalLeft, exit);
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
    if (value !== null) {
        frame.statement(new EvaluateValue(value));
    }
}
function empty(frame: mut<Frame>): Block {
    frame.begin();
    return frame.end();
}
function testStore(frame: mut<Frame>, page: Source, node: Store<Use>, place: ExpressionId): void {
    const previous = node.previous;
    if (previous !== null) {
        point(frame, page, previous.old);
        const old = page.body.binding(previous.saved);
        const observed = pointer(page.program, old.type, old.mode, page.layout)
            ? frame.expression(new Address(place, old.mode.mutable(), true))
            : page.layout.bitwise(old.type)
              ? place
              : frame.expression(new Cloned(place));
        save(frame, previous.saved, observed);
    }
    const value = operand(frame, page, node.value);
    if (
        !eventAt(page.body, node.replace).reachable ||
        page.program.types.kind(page.body.expression(node.value.expression).type).same(kindNever)
    ) {
        frame.statement(new EvaluateValue(value));
        return;
    }
    const wanted = page.body.expression(node.place.expression).type;
    const installed = deliverUnion(frame, page, node.value, value, wanted);
    replace(frame, page, node, place, installed);
}
function selectionArm(frame: mut<Frame>, page: Source, node: Choose<Use>, index: uint32): void {
    if (index === rowCount(node.arms)) {
        const miss = node.miss;
        if (miss !== null) {
            writeStatement(frame, page, miss);
        } else if (index !== 0) {
            const last = rowAt(node.arms, index - 1);
            const guard: borrow<Use | null> = last.guard;
            const count = rowCount(last.keys);
            const at = guard !== null ? guard.decision : count === 0 ? null : rowAt(last.keys, count - 1).decision;
            if (at !== null && is<Impossible>(outcomesAt(page.body, eventAt(page.body, at), frame.context).no)) {
                const excluded = frame.expression(new Excluded());
                frame.statement(new EvaluateValue(excluded));
            }
        }
        return;
    }
    const arm = rowAt(node.arms, index);
    const miss = node.miss;
    if (miss !== null && arm.body.position === miss.position && rowCount(arm.keys) === 0) {
        return selectionArm(frame, page, node, index + 1);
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
    selectionArm(frame, page, node, index + 1);
    const no = frame.end();
    frame.statement(new If(test, yes, no));
}
function protectedBody(frame: mut<Frame>, page: Source, node: Protected): void {
    const handler = node.handler;
    if (handler === null || !page.body.statement(handler.body).reachable) {
        writeStatement(frame, page, node.body);
        return;
    }
    const error = handler.error;
    const name = frame.handler(handler.body.position, error);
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
    if (event.resumesWaiting) {
        return true;
    }
    const normal: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).completed;
    return is<ContinueHere>(normal) || (is<Path>(normal) && is<Point>(normal.transfer.arrival));
}
