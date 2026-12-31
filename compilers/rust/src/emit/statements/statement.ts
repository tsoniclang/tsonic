import { contextIndex, eventAt, outcomesAt, written, writtenExit, writtenReturn } from "../frame/events.js";
import { separateRounds, tested } from "../expressions/separate.js";
import {
    AsyncSequence,
    ConstructorBody,
    type Invocation,
    SequenceBody,
    Task,
    signalCompleted,
    signalFailed,
    signalLeft,
} from "@program/targets/control/bodies";
import { nullable } from "../../layout/union.js";
import { Point, StatementRef, samePoint } from "@core/bodies/structure";
import { opShiftRightUnsigned } from "@syntax/tokens/operators";
import { arithmetic, checked, logicalRight } from "../values/number.js";
import { leave, payloadCount } from "./exits.js";
import { splitSignal } from "../cleanup/entries.js";
import { chainStart, inlineInput, writeChain } from "./chain.js";
import { completes, continues, excludesMiss, unchanged } from "../cleanup/route.js";
import { depart, proceed } from "../cleanup/entries.js";
import { Call, type ExpressionKind, FunctionValue, Literal, Read, Wait } from "@core/bodies/expressions";
import {
    Absurd,
    Address,
    Binary,
    Cloned,
    Excluded,
    type Expression,
    IfValue,
    Method,
    Negated,
    Optional,
    TailValue,
    Truth,
    Grown,
} from "../../tree/expression.js";
import { split } from "../operations/list.js";
import { deliverUnion } from "../values/union.js";
import type { ClosureKey } from "@core/storage/key";
import { rawCall } from "../expressions/expression.js";
import {
    BindingPattern,
    Cases,
    CaughtValue,
    Decompose,
    Destination,
    ErrorValue,
    Evaluate as EvaluateValue,
    Finalized,
    Group,
    Handled,
    Hold,
    Branch as If,
    IndexGuard,
    Declare as Local,
    Match,
    MatchArm,
    Return as NativeReturn,
    Remainder,
    Repeat,
    Resume,
    type Statement,
    Storage,
    Offer as YieldValue,
} from "../../tree/statement.js";
import {
    BoundCheck,
    CatchAt,
    FinalizeAt,
    type ItemDelivery,
    type Outcome,
    Path,
    Proven,
    Raise,
    type Suspension,
    TestOnly,
    type Use,
} from "@program/targets/control/events";
import { Id } from "@base/identity/id";
import type { Source } from "../frame/source.js";
import { Error, type borrow, is, type mut, type uint32 } from "@platform/core";
import {
    Branch,
    BreakLoop,
    Choose,
    CloseBody,
    ContinueLoop,
    Declare,
    Destructure,
    Evaluate,
    Loop,
    Offer,
    PatternCheck,
    Producer,
    Protected,
    ReturnValue,
    Sequence,
    Split,
    type StatementKind,
    Store,
    ThrowValue,
    Traversal,
    Update,
} from "@core/bodies/statements";
import type { Fault } from "@types/domains/operators";
import { type List, rowAt, rowCount } from "@platform/list";
import { IdList } from "@base/identity/list";
import {
    floating,
    kindArray,
    kindList,
    kindNever,
    kindString,
    kindUnion,
    kindVoid,
    numeric,
} from "@types/domains/domains";
import { Parameter } from "../../tree/type.js";
import type { Block } from "../../tree/block.js";
import type { Binding } from "../../tree/binding.js";
import { fieldPath } from "../../layout/packed.js";
import { type ExpressionId, type Frame, Growing } from "../frame/frame.js";
import { placeText } from "../frame/link.js";
import { operand, writeExpression, writeKeys, writeUse } from "../expressions/expression.js";
import { enterRegion } from "../cleanup/input.js";
import { suspend } from "../suspension/resume.js";
import { terminalAwait } from "../suspension/terminal.js";
import { discard, bindValue, ownerValue, save, namedConstant } from "../expressions/places.js";
import { divides, extendPlace, replace } from "./stores.js";
import { TraversalInput, close, deliver, loopTest, request, starts } from "./iteration.js";
import type { ConstantId } from "@core/storage/constant";
import { constant } from "../values/constant.js";
import { Forms } from "../types/typing.js";
import { endsPerWay, finalizerExit, residual, throughFinalizer } from "./finalizers.js";
import { readStored } from "../values/storage.js";
import { growsNot, growsOld } from "../expressions/growth.js";
import { wholeValue } from "../../layout/class.js";

export function writeStatement(frame: mut<Frame>, page: Source, id: StatementRef): void {
    if (!page.body.statement(id).reachable) {
        return;
    }
    frame.cross(id);
    const inside = divides(page.body.statement(id).kind);
    frame.enterBranch(inside);
    dispatch(frame, page, id);
    frame.leaveBranch(inside);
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
        const child = rowAt(node.children, i);
        const statement = page.body.statement(child);
        if (!statement.reachable) {
            continue;
        }
        if (is<Sequence>(statement.kind) && frame.binds(statement.kind.scope)) {
            const nested = block(frame, page, child);
            frame.statement(new Group(nested, true));
        } else {
            writeStatement(frame, page, child);
        }
    }
    if (first < rowCount(node.children)) {
        writeChain(frame, page, node, first);
    } else {
        point(frame, page, node.fallthrough);
    }
}

function writeEvaluate(frame: mut<Frame>, page: Source, id: StatementRef, node: Evaluate<Use>): void {
    const result = writeUse(frame, page, node.value, null);
    const child = page.body.expression(node.value.expression);
    if (is<Wait<Use, Suspension>>(child.kind) && page.program.types.kind(child.type).same(kindVoid)) {
        return;
    }
    if (result !== null) {
        discard(frame, result);
    }
}

function writeDeclare(frame: mut<Frame>, page: Source, id: StatementRef, node: Declare<Use>): void {
    const initial: borrow<Use | null> = node.initial;
    if (initial !== null) {
        const binding = page.body.binding(node.binding);
        if (binding.storage.directCallOnly) {
            const source = page.body.expression(initial.expression);
            const fn: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.kind;
            if (is<FunctionValue<Use>>(fn)) {
                const target = fn.functionId;
                if (is<Id<ClosureKey>>(target)) {
                    frame.bindDirect(node.binding, initial.expression, target);
                }
            }
        }
    }
    const given = initial === null ? null : writeUse(frame, page, initial, node.complete);
    if (given !== null && is<Absurd | Excluded>(frame.tree.expressionAt(given))) {
        return discard(frame, given);
    }
    const value =
        given === null || initial === null
            ? null
            : deliverUnion(frame, page, initial, given, page.body.binding(node.binding).type);
    const name = frame.name(node.binding);
    if (frame.tree.bindings.at(name).manual) {
        const parameter = new Parameter(name, frame.type(page, node.binding));
        let home = new Storage(parameter, false);
        home.initial = value;
        frame.statement(home);
    } else if (value !== null) {
        bindValue(frame, page, node.binding, value, true);
        frame.startValue(node.binding);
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
        if ((dynamic || skipped !== null) && binding !== null) {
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
                const path = page.layout.structs.path(type);
                frame.tree.usage.name(path);
                structure = path;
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
    let pattern = dynamic || skipped !== null ? null : new BindingPattern(structure, true);
    if (pattern !== null && rest === null) {
        pattern.whole = wholeValue(page.program, type, fixed ? rowCount(node.parts) : named.count());
    }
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
        if (!splitSignal(frame, page, event, signalFailed, null)) {
            depart(frame, page, outcome.transfer, null, null);
            written(frame, page, event, signalFailed, outcome);
        }
        const failed = frame.end();
        frame.statement(new IndexGuard(limit, node.index, failed, placeText(page.program, event.site)));
    } else {
        written(frame, page, event, signalFailed, outcome);
    }
    proceed(frame, page, node.check);
    const delivered = node.delivery;
    if (delivered !== null) {
        const target = frame.name(delivered.binding);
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
    const start = frame.unreadStart(node.place);
    const place = operand(frame, page, node.place);
    const condition = node.condition;
    if (condition === null) {
        const reads: uint32 = start === null ? 0 : frame.tree.reads(start);
        testStore(frame, page, id, node, place);
        frame.replaceStart(start, reads);
        return;
    }
    point(frame, page, condition.old);
    const old = condition.presence ? frame.expression(new Method(place, "is_some")) : place;
    const formed = condition.when ? old : frame.expression(new Negated(old));
    const test = tested(frame, page, condition.decision, formed);
    frame.begin();
    testStore(frame, page, id, node, place);
    const yes = frame.end();
    const no = empty(frame);
    frame.statement(new If(test, yes, no));
    point(frame, page, condition.decision);
}

function writeUpdate(frame: mut<Frame>, page: Source, id: StatementRef, node: Update<Use>): void {
    const place = operand(frame, page, node.place);
    point(frame, page, node.old);
    const saved = node.saved;
    const read = readStored(frame.tree, place);
    const old = saved === null ? read : save(frame, page, saved, read);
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
    const condition = operand(frame, page, node.test);
    const at = node.test.decision;
    const formed = frame.crossValue(at, condition, false);
    const test = tested(frame, page, at, formed);
    const incoming = frame.assembled;
    const yes = block(frame, page, node.yes);
    const afterYes = frame.assembled;
    frame.assembled = incoming;
    const no =
        node.no === null && excludesMiss(frame, page, node.test.decision)
            ? excludedBlock(frame)
            : block(frame, page, node.no);
    if (node.no !== null && !completes(frame, page, node.no)) {
        frame.assembled = afterYes;
    }
    frame.statement(new If(test, yes, no));
    if (at !== null) {
        point(frame, page, at);
    }
}

function writeChoose(frame: mut<Frame>, page: Source, id: StatementRef, node: Choose<Use>): void {
    const miss = node.miss;
    const domain = numeric(page.program.types.kind(page.body.expression(node.subject.expression).type));
    // Rust compares floating point numbers by a condition, never by a pattern.
    const fractional = domain !== null && floating(domain);
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        if (miss !== null && arm.body.position === miss.position && rowCount(arm.keys) === 0) {
            continue;
        }
        if (arm.guard !== null || arm.constants === null || fractional) {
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
            const key =
                namedConstant(frame, page, rowAt(arm.keys, j)) ?? constant(frame.tree, forms, rowAt(constants, j));
            if (key === null) {
                throw new Error("Missing Rust pattern representation");
            }
            keys.append(key);
        }
        const body = block(frame, page, arm.body);
        const alternatives = frame.tree.expressions.run(keys);
        frame.emission.labels(page.body, page.cleanup, id, i);
        arms.append(frame.tree.arms.add(new MatchArm(alternatives, body)));
    }
    const last = rowCount(node.arms) === 0 ? null : rowCount(node.arms) - 1;
    let excluded = false;
    if (miss === null && last !== null) {
        const arm = rowAt(node.arms, last);
        const count = rowCount(arm.keys);
        const at = arm.decision;
        excluded =
            at !== null
                ? excludesMiss(frame, page, at)
                : count !== 0 && excludesMiss(frame, page, rowAt(arm.keys, count - 1).decision);
    }
    const other = excluded ? excludedBlock(frame) : block(frame, page, miss);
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
    if (!starts(page, node)) {
        point(frame, page, node.onContinue);
        return;
    }
    separateRounds(frame, page, id);
    const label = id.position;
    frame.openLoop(label, node.step === null && !node.testAfterBody);
    frame.begin();
    const test = node.testAfterBody ? null : loopTest(frame, page, node, label);
    const prepare = frame.end();
    frame.begin();
    writeStatement(frame, page, node.body);
    point(frame, page, node.onContinue);
    const body = frame.end();
    // Only a declaration in this loop has no use after the last round.
    // Check body writes before emitting the advance itself.
    let counter: Id<Binding> | null = null;
    if (initial !== null && !node.testAfterBody) {
        const start: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(initial).kind;
        if (is<Declare<Use>>(start)) {
            const name = frame.name(start.binding);
            const storage = page.body.binding(start.binding).storage;
            if (!storage.addressRequired && !storage.captured && !storage.sharedCell && !frame.tree.mutable(name)) {
                counter = name;
            }
        }
    }
    frame.begin();
    const step = node.step;
    if (step !== null && page.body.statement(step).reachable) {
        writeStatement(frame, page, step);
    }
    if (node.testAfterBody) {
        loopTest(frame, page, node, label);
    }
    const next = frame.end();
    let head = frame.closeLoop(label, prepare, test);
    head.counter = counter;
    frame.statement(new Repeat(label, body, next, null, head));
    point(frame, page, node.onBreak);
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
        const saved = node.source.save;
        if (saved !== null) {
            // Each successful request replaces the continuation owned by this binding.
            const owner = frame.name(saved);
            const rest = frame.tree.read(cursor);
            frame.tree.substitute(owner, rest);
        }
    }
    separateRounds(frame, page, id);
    frame.openLoop(id.position, true);
    frame.begin();
    const scan = request(frame, page, node, new TraversalInput(id.position, source, cursor));
    deliver(frame, page, node);
    writeStatement(frame, page, node.body);
    // An item that the body leaves alone ends with its round.
    point(frame, page, node.onContinue);
    const body = frame.end();
    const none = empty(frame);
    const head = frame.closeLoop(id.position, none, null);
    frame.statement(new Repeat(id.position, body, none, scan, head));
    close(frame, page, node);
    point(frame, page, node.onBreak);
    writtenExit(frame, page, node.exhausted);
}

function writeProtected(frame: mut<Frame>, page: Source, id: StatementRef, node: Protected): void {
    const finalizer = node.finalizer;
    if (finalizer === null) {
        protectedBody(frame, page, node);
        point(frame, page, node.after);
        return;
    }
    const finish = finalizerExit(page, finalizer);
    const split = endsPerWay(page, finish);
    const native =
        finish.resumesWaiting && !split && !is<ConstructorBody | Task | SequenceBody | AsyncSequence>(page.body.form);
    if (native && caughtReturn(frame, page, node, finalizer)) {
        return;
    }
    const start = rowCount(frame.routes);
    frame.begin();
    frame.openLabel();
    const before = frame.firstRoute;
    frame.firstRoute = start;
    protectedBody(frame, page, node);
    frame.firstRoute = before;
    frame.closeLabel();
    const body = frame.end();
    const limit = rowCount(frame.routes);
    let forward = native && page.body.signature.fails && eventAt(page.body, node.after).reachable;
    let active: FinalizeAt | null = null;
    let carries: uint32 = 0;
    for (let i: uint32 = start; i < limit; i += 1) {
        const route = rowAt(frame.routes, i);
        if (route.entry.body.position !== finalizer.position) {
            continue;
        }
        if (active === null) {
            active = route.entry;
        }
        if (route.resume.payload !== null) {
            carries += 1;
        }
        const after = route.after;
        if (!route.raises && (after === null || !samePoint(after, node.after))) {
            forward = false;
        }
    }
    if (active === null) {
        frame.statement(new Group(body, false));
        point(frame, page, node.after);
        return;
    }
    const payloads = carries > 1 ? payloadCount(frame, page, finalizer, start) : carries;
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
    let wrapped = new Finalized(finalizer.position, body, cleanup, payloads);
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
                frame.statement(new Group(arm.body, false));
                const tail = frame.end();
                routes.append(frame.tree.addStatement(new Resume(arm.number, tail, arm.error, arm.payload), 0));
            } else {
                routes.append(frame.tree.addStatement(arm, 0));
            }
        }
        const arms = frame.tree.block(routes);
        frame.statement(new Cases(finalizer.position, arms));
    }
    point(frame, page, node.after);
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
    const invocation = outcomesAt(page.body, invoke, frame.context);
    const failed: borrow<Outcome | null> = invocation.failed;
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
    written(frame, page, invoke, signalCompleted, invocation.completed);
    written(frame, page, invoke, signalFailed, failed);
    writtenReturn(frame, page, first.site);
    writtenReturn(frame, page, second.site);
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
        const source = page.body.expression(input.expression);
        if (
            source.reachable &&
            page.program.types.kind(source.type).same(kindNever) &&
            !is<Absurd | Excluded>(frame.tree.expressionAt(value))
        ) {
            // A place of a type without values has no successor either.
            const absurd = frame.expression(new Absurd(value));
            leave(frame, page, id, absurd);
            return;
        }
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
    const item = page.program.types.argument(page.body.signature.result.type, 0);
    const delivered = deliverUnion(frame, page, node.value, value, item);
    const wait: borrow<Suspension> = node.waiting;
    for (let i: uint32 = 0; i < rowCount(wait.cases); i += 1) {
        const active = rowAt(wait.cases, i);
        if (active.context !== contextIndex(page.body, eventAt(page.body, wait.point), frame.context)) {
            continue;
        }
        frame.offered = active.offer;
        const closing = suspend(frame, page, wait, active);
        frame.offered = null;
        const policy = page.layout.releasePolicy(page.body.expression(node.value.expression).type);
        const suspension = new YieldValue(delivered, policy, closing);
        frame.statement(suspension);
        return;
    }
}

function block(frame: mut<Frame>, page: Source, id: StatementRef | null): Block {
    frame.begin();
    if (id !== null) {
        if (page.body.statement(id).reachable) {
            writeStatement(frame, page, id);
        } else {
            const excluded = frame.expression(new Excluded());
            frame.statement(new EvaluateValue(excluded));
        }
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
    const active = frame.context;
    if (
        frame.insideFinalizer &&
        active !== null &&
        samePoint(finalizerExit(page, active.body).point, at) &&
        endsPerWay(page, event)
    ) {
        return;
    }
    // A local completion can enter another finalizer under distinct waiting
    // routes. Use the same grouped completion as every other checked step.
    proceed(frame, page, at);
    const answers = outcomesAt(page.body, event, frame.context);
    const left: borrow<Outcome | null> = answers.left;
    if (left === null || splitSignal(frame, page, event, signalLeft, null)) {
        return;
    }
    written(frame, page, event, signalLeft, left);
    if (!is<Path>(answers.completed) && is<Path>(left)) {
        depart(frame, page, left.transfer, null, null);
    }
}
function excludedBlock(frame: mut<Frame>): Block {
    frame.begin();
    const value = frame.expression(new Excluded());
    frame.statement(new EvaluateValue(value));
    return frame.end();
}
function empty(frame: mut<Frame>): Block {
    frame.begin();
    return frame.end();
}
function testStore(frame: mut<Frame>, page: Source, id: StatementRef, node: Store<Use>, place: ExpressionId): void {
    frame.growing = new Growing(id, place);
    const previous = node.previous;
    if (previous !== null) {
        point(frame, page, previous.old);
        if (growsOld(frame, page, node) === growsNot) {
            const old = page.body.binding(previous.saved);
            const observed = page.layout.pointer(old.type, old.mode)
                ? frame.expression(new Address(place, old.mode.mutable(), true))
                : page.layout.bitwise(old.type)
                  ? place
                  : frame.expression(new Cloned(place));
            save(frame, page, previous.saved, observed);
        }
    }
    const value = operand(frame, page, node.value);
    frame.growing = null;
    const grown = frame.tree.expressionAt(value);
    if (is<Grown>(grown)) {
        extendPlace(frame, page, node, place, grown);
        return;
    }
    if (
        !eventAt(page.body, node.replace).reachable ||
        page.program.types.kind(page.body.expression(node.value.expression).type).same(kindNever)
    ) {
        discard(frame, value);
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
            const excludedMiss =
                guard !== null
                    ? excludesMiss(frame, page, guard.decision)
                    : last.decision !== null
                      ? excludesMiss(frame, page, last.decision)
                      : count !== 0 && excludesMiss(frame, page, rowAt(last.keys, count - 1).decision);
            if (excludedMiss) {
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
    const formed = writeKeys(frame, page, arm, 0);
    let test = tested(frame, page, arm.decision, formed);
    const guard: borrow<Use | null> = arm.guard;
    if (guard !== null) {
        frame.begin();
        const formed = operand(frame, page, guard);
        const condition = tested(frame, page, guard.decision, formed);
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
    if (guard !== null && guard.decision !== null) {
        point(frame, page, guard.decision);
    }
    const joint = arm.decision;
    if (joint !== null) {
        point(frame, page, joint);
        return;
    }
    for (let i = rowCount(arm.keys); i > 0; i -= 1) {
        const key = rowAt(arm.keys, i - 1).decision;
        if (key !== null) {
            point(frame, page, key);
        }
    }
}
function protectedBody(frame: mut<Frame>, page: Source, node: Protected): void {
    const handler = node.handler;
    if (handler === null || !page.body.statement(handler.body).reachable) {
        writeStatement(frame, page, node.body);
        return;
    }
    const error = handler.error;
    const name = frame.handler(handler.body.position, error);
    const incoming = frame.assembled;
    frame.openLabel();
    const body = block(frame, page, node.body);
    const fallsThrough = completes(frame, page, node.body);
    if (!fallsThrough) {
        frame.closeLabel();
    }
    const afterBody = frame.assembled;
    frame.assembled = incoming;
    const caught = block(frame, page, handler.body);
    if (fallsThrough) {
        frame.closeLabel();
    }
    if (!completes(frame, page, handler.body)) {
        frame.assembled = afterBody;
    }
    if (!frame.caught(handler.body.position)) {
        // Every failure of the body has gone, so the handler has no way in.
        frame.statement(new Group(body, true));
        return;
    }
    frame.statement(new Handled(name, body, caught, fallsThrough));
}
