import { comparison } from "./choices.js";
import { bounds, decision, knownDecision, protectedOperation, testInput } from "../expressions/result.js";
import { runtimeDropBytes, runtimeGaps, runtimeLeaveOut, runtimeMakeBytes } from "../../runtime/catalog.js";
import { intrinsicArray } from "../../tree/intrinsic.js";
import {
    signalCompleted as completed,
    signalLeft as left,
    signalFailed as failed,
    signalReplacement as replacement,
} from "@program/targets/control/bodies";
import { nativeStep, canFail, checkResults, explicitWork } from "../cleanup/groups.js";
import { writeSignal, complete, resumeWaiting, protectedWork, quiet } from "../cleanup/entries.js";
import { activate } from "../cleanup/ends.js";
import { type ExpressionKind, Read } from "@core/bodies/expressions";
import { AsyncSequence, type Invocation, Task } from "@program/targets/control/bodies";
import type { Types } from "@types/formation/formation";
import { copied, same } from "../values/copy.js";
import { closeEnds, openEnd } from "../cleanup/ordered.js";
import {
    type StatementKind,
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
    Cursor,
} from "@core/bodies/statements";
import { BindingRef, StatementRef, Observe, type Point } from "@core/bodies/structure";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import {
    type ItemDelivery,
    type Location,
    SelectOnly,
    type Suspension,
    type Use,
} from "@program/targets/control/events";
import { type Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type List, rowAt, rowCount } from "@platform/list";
import type { ConstantId } from "@core/storage/constant";
import { constantValue } from "../values/constant.js";
import { ArrayShape, ListShape, type Shape } from "../../layout/model/shape.js";
import { cell } from "../../layout/loans/forms.js";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { Assign, Choice, Element, type Expression, YieldValue } from "../../tree/expression.js";
import { TruthLiteral } from "../../tree/literal.js";
import { operatorLess, operatorNot } from "../../tree/operator.js";
import {
    DoWhile,
    ArrayPattern,
    Case,
    Caught,
    Evaluate as Effect,
    Group,
    If,
    Protect,
    Raise,
    Repeat,
    Return,
    type Statement,
    Switch,
    Variable,
    ForOf,
} from "../../tree/statement.js";
import { transferUse, writeAs, writeUse, writeValue, writeWhole } from "../expressions/expression.js";
import { selectPlace, takesOriginal } from "../expressions/places.js";
import { binding } from "../frame/bindings.js";
import { constructed, declare } from "../frame/declarations.js";
import { eventAt } from "../frame/events.js";
import {
    binary,
    type ExpressionId,
    integer,
    invokeMember,
    list,
    member,
    nothing,
    reference,
    unary,
} from "../frame/expression.js";
import { beginClose, bypassClosed, closePaused } from "../suspension/close.js";
import { resume, suspend } from "../suspension/resume.js";
import { arithmetic } from "../values/number.js";
import { Address, Stored } from "../frame/address.js";
import { content, fieldRow } from "../values/place.js";
import { countOf, Whole } from "../values/slice.js";
import { present } from "../values/union.js";
import { arrive, depart, jump, usedLabel } from "./exits.js";
import { directPrevious, replace } from "./stores.js";
import { chooseLoops, loopTest, request, exhaustionWork, exhaust, close } from "./iteration.js";

export function writeStatement(frame: mut<Frame>, source: Source, id: StatementRef): void {
    const row = source.body.statement(id);
    if (!row.reachable) {
        return;
    }
    frame.enterLevel(row.site);
    frame.link.from(source.program, row.site);
    if (frame.depth <= 384) {
        const start = frame.start();
        selected(frame, source, id);
        frame.annotate(source.program, row.site, start);
    }
    frame.leaveLevel();
}

export function writeSequence(frame: mut<Frame>, source: Source, id: StatementRef, node: Sequence): void {
    chooseLoops(frame, source, node);
    activate(frame, source, node);
    openEnd(frame, source, node.scope, null);
    const active = frame.active;
    if (active === null || active.position !== id.position) {
        complete(frame, source, node.enter);
    } else if (quiet(frame, source, node.enter)) {
        nativeStep(frame, source, eventAt(source.body, node.enter), completed);
    }
    for (let i: uint32 = 0; i < rowCount(node.children); i += 1) {
        const child = rowAt(node.children, i);
        const later = i + 1 < rowCount(node.children) ? rowAt(node.children, i + 1) : null;
        const unset = later === null ? null : declaredLater(frame, source, child, later);
        if (unset !== null) {
            frame.unset = unset;
        }
        nameParts(frame, source, node, i);
        writeStatement(frame, source, child);
        if (i + 1 < rowCount(node.children) && source.body.statement(rowAt(node.children, i + 1)).reachable) {
            const statement = source.body.statement(child);
            if (statement.reachable && is<Declare<Use>>(statement.kind)) {
                openEnd(frame, source, node.scope, statement.kind.complete);
            }
        }
    }
    const end = eventAt(source.body, node.fallthrough);
    if (end.reachable) {
        writeSignal(frame, source, end, completed, null);
        writeSignal(frame, source, end, left, null);
        const active = frame.active;
        if (active !== null && active.position === id.position) {
            resumeWaiting(frame, source);
        }
    }
    closeEnds(frame, source, node.scope);
}

// The locals that the declarations after a decomposition give to its unnamed parts.
function nameParts(frame: mut<Frame>, source: Source, node: Sequence, position: uint32): void {
    const row = source.body.statement(rowAt(node.children, position));
    if (!row.reachable || !is<Destructure<Use>>(row.kind) || frame.armDepth !== 0) {
        return;
    }
    const types: borrow<Types> = source.program.types;
    for (let i = position + 1; i < rowCount(node.children); i += 1) {
        const kind: borrow<StatementKind<Use, Suspension, ItemDelivery>> = source.body.statement(
            rowAt(node.children, i),
        ).kind;
        if (!is<Declare<Use>>(kind)) {
            return;
        }
        const initial: borrow<Use | null> = kind.initial;
        if (initial === null) {
            return;
        }
        const taken = source.body.expression(initial.expression);
        const read: borrow<ExpressionKind<Use, Invocation, Suspension>> = taken.kind;
        if (!is<Read>(read)) {
            return;
        }
        const slot = read.root;
        const local = source.body.binding(kind.binding);
        if (
            is<BindingRef>(slot) &&
            initial.save === null &&
            initial.convert === null &&
            quiet(frame, source, initial.observe) &&
            frame.homes.unnamed(slot) &&
            frame.homes.key(slot) === null &&
            frame.homes.key(kind.binding) === null &&
            !cell(types, local) &&
            source.body.binding(slot).type.position === local.type.position &&
            same(source.layout, local.type)
        ) {
            frame.partNames.insert(slot.position, 0, kind.binding.position);
        }
    }
}

// The home that a decomposition declares for a part.
function partHome(frame: Frame, source: Source, slot: BindingRef): BindingRef {
    const local = frame.partNames.lookup(slot.position, 0);
    return local === null ? slot : new BindingRef(source.body.owner, local);
}

// The names that the decomposition declared stand for its parts.
function standForParts(frame: mut<Frame>, source: Source, node: Destructure<Use>): void {
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const slot = rowAt(node.parts, i).binding;
        if (slot === null) {
            continue;
        }
        const local = partHome(frame, source, slot);
        if (local.position !== slot.position) {
            const value = frame.homes.value(local);
            frame.homes.alias(slot, value, null, value);
        }
    }
}

// The local of a declaration without a value, if the next statement stores the whole of it.
function declaredLater(frame: Frame, source: Source, id: StatementRef, next: StatementRef): BindingRef | null {
    const row = source.body.statement(id);
    if (!row.reachable || !is<Declare<Use>>(row.kind) || row.kind.initial !== null || frame.armDepth !== 0) {
        return null;
    }
    const local = row.kind.binding;
    const home = source.body.binding(local);
    if (!home.mode.owned() || home.storage.captured || cell(source.program.types, home)) {
        return null;
    }
    let at = next;
    while (true) {
        const found = source.body.statement(at);
        if (!found.reachable) {
            return null;
        }
        const kind: borrow<StatementKind<Use, Suspension, ItemDelivery>> = found.kind;
        if (is<Sequence>(kind)) {
            if (rowCount(kind.children) === 0 || rowAt(source.cleanup.regions, kind.scope.position) !== null) {
                return null;
            }
            at = rowAt(kind.children, 0);
            continue;
        }
        if (!is<Store<Use>>(kind) || kind.condition !== null || kind.previous !== null) {
            return null;
        }
        const place: borrow<Location | null> = kind.place.place;
        if (place === null || rowCount(place.path) !== 0) {
            return null;
        }
        const root = place.root;
        const same = is<BindingRef>(root) && root.position === local.position;
        const event = eventAt(source.body, kind.replace);
        return same && !explicitWork(frame, source, event, replacement) ? local : null;
    }
}

export function writeEvaluate(frame: mut<Frame>, source: Source, id: StatementRef, node: Evaluate<Use>): void {
    const value = writeValue(frame, source, node.value);
    frame.effect(value);
}

export function writeDeclare(frame: mut<Frame>, source: Source, id: StatementRef, node: Declare<Use>): void {
    const initial: borrow<Use | null> = node.initial;
    if (initial === null) {
        const unset = frame.unset;
        if (unset === null || unset.position !== node.binding.position) {
            declare(frame, source, node.binding, null);
        }
    } else {
        const outer = frame.declaring;
        frame.declaring = id;
        const observed = writeWhole(frame, source, initial);
        const input = writeAs(frame, source, initial, source.body.binding(node.binding).type, observed);
        frame.declaring = outer;
        declare(frame, source, node.binding, input);
    }
    complete(frame, source, node.complete);
}

export function writeDestructure(frame: mut<Frame>, source: Source, id: StatementRef, node: Destructure<Use>): void {
    const input = writeUse(frame, source, node.source);
    const type = source.body.expression(node.source.expression).type;
    const shape = source.layout.shapes.at(type);
    const dense = is<ArrayShape>(shape) ? !shape.packed && !shape.half : is<ListShape>(shape) && !shape.packed;
    const count = node.count;
    const skipped = node.skipped;
    const base = count === null ? input.value : frame.keep(input.value, "parts");
    if (count !== null) {
        const size = countOf(frame, source, type, base);
        declare(frame, source, count, new Stored(size, null));
    }
    let native = dense && count === null && skipped === null && !source.layout.outside.gives(type);
    let rest = false;
    let names = new IdList<Binding>();
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        const slot = part.binding === null ? null : partHome(frame, source, part.binding);
        if (
            (part.field !== null && part.field !== i) ||
            part.selector !== null ||
            slot === null ||
            frame.homes.key(slot) !== null ||
            source.body.binding(slot).mutable ||
            !quiet(frame, source, part.acquire)
        ) {
            native = false;
            break;
        }
        rest = part.rest;
        names.append(frame.homes.name(slot));
    }
    if (native) {
        const run = frame.link.tree.bindings.run(names);
        frame.statement(new ArrayPattern(run, rest, base));
    } else {
        const from = frame.keep(base, "parts");
        const data = is<ListShape>(shape) && shape.packed ? member(frame.link.tree, from, "data") : from;
        let holes = new IdList<Expression>();
        let named = new IdList<Expression>();
        let hasRest = false;
        for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
            const part = rowAt(node.parts, i);
            const select: borrow<Use | null> = part.selector;
            const position = select === null ? integer(frame.link.tree, i) : writeUse(frame, source, select).value;
            const index = select === null ? position : frame.keep(position, "index");
            const field = part.field;
            const slot = part.binding === null ? null : partHome(frame, source, part.binding);
            if (slot !== null) {
                let value: ExpressionId;
                if (field !== null && !is<ArrayShape>(shape) && !is<ListShape>(shape)) {
                    value = member(frame.link.tree, from, fieldRow(source, type, field).name);
                } else if (part.rest) {
                    hasRest = true;
                    if (skipped !== null) {
                        const gaps = skippedItems(frame, from, holes, true);
                        declare(frame, source, skipped, new Stored(gaps, null));
                    }
                    value = restValue(frame, shape, from, i);
                } else {
                    if (skipped !== null) {
                        named.append(index);
                    }
                    value = frame.link.tree.addExpression(new Element(data, index));
                    if (count !== null) {
                        const exists = binary(frame.link.tree, operatorLess, index, frame.homes.value(count));
                        const absent = nothing(frame.link.tree);
                        value = frame.link.tree.addExpression(new Choice(exists, value, absent));
                    }
                }
                declare(frame, source, slot, new Stored(value, null));
            } else if (skipped !== null) {
                holes.append(index);
            }
            complete(frame, source, part.acquire);
        }
        if (skipped !== null && !hasRest) {
            const items = skippedItems(frame, from, named, false);
            declare(frame, source, skipped, new Stored(items, null));
        }
    }
    standForParts(frame, source, node);
    // Taking the source installs the staged owners as a group.
    complete(frame, source, node.source.handoff);
    complete(frame, source, node.complete);
}

export function writePatternCheck(frame: mut<Frame>, source: Source, id: StatementRef, node: PatternCheck<Use>): void {
    const limit = writeUse(frame, source, node.limit);
    frame.effect(limit.value);
    bounds(frame, source, node.check, null);
    complete(frame, source, node.check);
    const delivery = node.delivery;
    if (delivery !== null) {
        const input = new Stored(frame.homes.value(delivery.staged), frame.homes.key(delivery.staged));
        declare(frame, source, delivery.binding, input);
        complete(frame, source, delivery.acquire);
    }
}

function storeValue(frame: mut<Frame>, source: Source, id: StatementRef, node: Store<Use>, destination: Address): void {
    const target = source.body.expression(node.place.expression).type;
    frame.storing = id;
    frame.enter();
    const input = writeWhole(frame, source, node.value);
    const value = writeAs(frame, source, node.value, target, input);
    const items = frame.leave();
    const prefix = frame.prefix;
    const key = destination.key;
    let address = destination;
    if (key !== null && (items.count() !== 0 || prefix !== null)) {
        const base = frame.keep(destination.base, "base");
        const index = frame.keep(key, "index");
        address = new Address(base, index, destination.known, destination.companion);
    }
    if (prefix !== null) {
        frame.statement(new Variable(prefix, null));
    }
    for (let i: uint32 = 0; i < items.count(); i += 1) {
        frame.include(items.at(i));
    }
    replace(frame, source, node, address, value);
    frame.prefix = null;
    frame.storing = null;
}

export function writeStore(frame: mut<Frame>, source: Source, id: StatementRef, node: Store<Use>): void {
    const direct =
        node.previous === null &&
        node.condition === null &&
        !explicitWork(frame, source, eventAt(source.body, node.replace), replacement);
    const destination = selectedAddress(frame, source, node.place, direct);
    const previous = node.previous;
    if (previous !== null) {
        const old = content(frame.link.tree, destination);
        const event = eventAt(source.body, previous.old);
        const type = source.body.binding(previous.saved).type;
        const input = is<Observe>(event.phase) ? copied(frame.link, source.layout, type, old) : old;
        if (directPrevious(frame, source, node)) {
            frame.homes.alias(previous.saved, input, null, input);
        } else {
            declare(frame, source, previous.saved, new Stored(input, null));
        }
        complete(frame, source, previous.old);
    }
    const condition = node.condition;
    if (condition === null) {
        storeValue(frame, source, id, node, destination);
        return;
    }
    const old = content(frame.link.tree, destination);
    const before = quiet(frame, source, condition.old) ? old : frame.keep(old, "old");
    complete(frame, source, condition.old);
    const saved = decision(frame, source, condition.decision, new Stored(before, null), condition.presence);
    const known = knownDecision(frame, source, condition.decision);
    if (known !== null) {
        frame.effect(saved.value);
        if (known === condition.when) {
            storeValue(frame, source, id, node, destination);
        }
        complete(frame, source, condition.decision);
        return;
    }
    const test = condition.presence ? present(frame.link.tree, saved.value) : saved.value;
    const branch = condition.when ? test : unary(frame.link.tree, operatorNot, test);
    frame.enterArm();
    storeValue(frame, source, id, node, destination);
    const items = frame.leaveArm();
    const yes = frame.link.tree.block(items);
    frame.statement(new If(branch, yes, null));
    complete(frame, source, condition.decision);
}

export function writeUpdate(frame: mut<Frame>, source: Source, id: StatementRef, node: Update<Use>): void {
    const target = selectedAddress(frame, source, node.place, false);
    const before = content(frame.link.tree, target);
    frame.enter();
    complete(frame, source, node.old);
    const input = writeWhole(frame, source, node.right);
    const right = frame.leave();
    const point = eventAt(source.body, node.compute);
    const protects = explicitWork(frame, source, point, failed);
    // JavaScript reads the old value before the right operand, so only a statement between them needs a name.
    const inline = right.count() === 0 || (frame.link.tree.inert(before) && frame.link.tree.checksOnly(right));
    const old = inline && !protects ? before : frame.keep(before, "old");
    for (let i: uint32 = 0; i < right.count(); i += 1) {
        frame.include(right.at(i));
    }
    const operand = protects ? frame.keep(input.value, "right") : input.value;
    const site = point.check === null ? null : node.operation.operator.label;
    frame.enter();
    const operation = arithmetic(frame, node.operation, old, operand, site);
    const value = protectedOperation(frame, source, point, new Stored(operation, null), false).value;
    const computed = quiet(frame, source, node.compute) ? value : frame.keep(value, "next");
    complete(frame, source, node.compute);
    replace(frame, source, node, target, new Stored(computed, null));
}

export function writeSplit(frame: mut<Frame>, source: Source, id: StatementRef, node: Split<Use>): void {
    const sourceValue = writeValue(frame, source, node.source);
    const base = frame.keep(sourceValue, "source");
    const boundary = writeUse(frame, source, node.at);
    const at = frame.keep(boundary.value, "boundary");
    const type = source.body.expression(node.source.expression).type;
    const whole = new Whole(frame, source, type, base);
    const begin = eventAt(source.body, node.begin);
    if (begin.reachable && canFail(begin)) {
        frame.enter();
        const zero = integer(frame.link.tree, 0);
        whole.check(frame, zero, at, "Split");
        const check = frame.leave();
        const body = frame.link.tree.block(check);
        protectedWork(frame, source, body, begin, null);
    } else {
        nativeStep(frame, source, begin, failed);
    }
    // Nobody can read a half without a name.
    if (source.body.binding(node.left).name !== null) {
        const first = whole.before(frame, at);
        declare(frame, source, node.left, new Stored(first, null));
    }
    complete(frame, source, node.begin);
    if (source.body.binding(node.right).name !== null) {
        const second = whole.after(frame, at, null);
        declare(frame, source, node.right, new Stored(second, null));
    }
    complete(frame, source, node.end);
}

export function writeBranch(frame: mut<Frame>, source: Source, id: StatementRef, node: Branch<Use>): void {
    const given = writeUse(frame, source, node.test);
    const test = decision(frame, source, node.test, given, false);
    const known = knownDecision(frame, source, node.test.decision);
    if (known !== null) {
        frame.effect(test.value);
        const selected = known ? node.yes : node.no;
        if (selected !== null) {
            const chosen = block(frame, source, selected);
            frame.statement(new Group(null, chosen));
        }
    } else {
        const yes = block(frame, source, node.yes);
        const other = node.no;
        const no = other === null ? null : block(frame, source, other);
        frame.statement(new If(test.value, yes, no));
    }
    const finish = node.test.decision;
    if (finish !== null) {
        complete(frame, source, finish);
    }
}

function terminalMiss(node: Choose<Use>, position: uint32): boolean {
    const miss = node.miss;
    return (
        miss !== null &&
        position + 1 === rowCount(node.arms) &&
        rowAt(node.arms, position).body.position === miss.position
    );
}

export function writeChoose(frame: mut<Frame>, source: Source, id: StatementRef, node: Choose<Use>): void {
    const subject = writeUse(frame, source, node.subject);
    const given = testInput(frame, source, node.subject, subject);
    if (!simple(node)) {
        frame.effect(given.value);
        return guarded(frame, source, node);
    }
    const enclosing = frame.breakTarget;
    frame.breakTarget = null;
    const miss = node.miss;
    const other = miss === null ? null : block(frame, source, miss);
    let next: Id<Case> | null = null;
    for (let i = rowCount(node.arms); i > 0; i -= 1) {
        const arm = rowAt(node.arms, i - 1);
        const labels: borrow<List<ConstantId> | null> = arm.constants;
        if (labels === null || rowCount(labels) === 0) {
            continue;
        }
        frame.emission.labels(source.body, source.cleanup, id, i - 1);
        if (terminalMiss(node, i - 1)) {
            continue;
        }
        const body = block(frame, source, arm.body);
        const count = rowCount(labels);
        for (let j = count; j > 0; j -= 1) {
            const key = constantValue(frame.link, source.program, source.layout, rowAt(labels, j - 1));
            next = frame.link.tree.cases.add(new Case(key, j === count ? body : null, next));
        }
    }
    frame.breakTarget = enclosing;
    if (next === null) {
        frame.effect(given.value);
        if (other !== null) {
            frame.statement(new Group(null, other));
        }
    } else {
        frame.statement(new Switch(given.value, next, other));
    }
}

export function writeLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: Loop<Use>): void {
    const initial = node.initial;
    let header: Variable | null = null;
    if (initial !== null) {
        frame.enter();
        writeStatement(frame, source, initial);
        const first = frame.leave();
        header = node.step === null ? null : headerVariable(frame, source, initial, first);
        for (let i: uint32 = 0; header === null && i < first.count(); i += 1) {
            frame.include(first.at(i));
        }
    }
    const last = loopStep(frame, source, node);
    const step = node.testAfterBody ? null : headerStep(frame, last);
    if (step !== null) {
        frame.steps.insert(id.position, 0, 1);
    }
    let condition: ExpressionId | null = null;
    frame.enter();
    if (!node.testAfterBody) {
        condition = loopTest(frame, source, node);
    }
    loopBody(frame, source, id, node.body, node.onContinue);
    for (let i: uint32 = 0; step === null && i < last.count(); i += 1) {
        frame.include(last.at(i));
    }
    if (node.testAfterBody) {
        condition = loopTest(frame, source, node);
    }
    const items = frame.leave();
    const code = frame.link.tree.block(items);
    const loop = usedLabel(frame, id, false, node.label);
    if (node.testAfterBody && condition !== null) {
        frame.statement(new DoWhile(loop, code, condition));
    } else {
        if (header !== null && step === null) {
            frame.statement(header);
            header = null;
        }
        const proof = source.body.statement(id).counted;
        const count = header !== null && condition !== null && step !== null && proof !== null && proof.step === 1;
        frame.statement(new Repeat(loop, condition, count ? null : step, code, header));
    }
    complete(frame, source, node.onBreak);
}

function loopStep(frame: mut<Frame>, source: Source, node: Loop<Use>): IdList<Statement> {
    const step = node.step;
    frame.enter();
    if (step !== null) {
        writeStatement(frame, source, step);
    }
    return frame.leave();
}

// The step in a header is one expression.
function headerStep(frame: Frame, items: IdList<Statement>): ExpressionId | null {
    if (items.count() !== 1) {
        return null;
    }
    const only = frame.link.tree.statementAt(items.at(0));
    return is<Effect>(only) ? only.value : null;
}

// JavaScript gives each round a variable of its own, so a closure must not capture it.
function headerVariable(frame: Frame, source: Source, id: StatementRef, items: IdList<Statement>): Variable | null {
    let at = id;
    while (true) {
        const kind: borrow<StatementKind<Use, Suspension, ItemDelivery>> = source.body.statement(at).kind;
        if (is<Sequence>(kind) && rowCount(kind.children) === 1) {
            at = rowAt(kind.children, 0);
            continue;
        }
        if (!is<Declare<Use>>(kind) || items.count() !== 1) {
            return null;
        }
        const home = source.body.binding(kind.binding);
        const only = frame.link.tree.statementAt(items.at(0));
        return is<Variable>(only) && !home.storage.captured ? only : null;
    }
}

export function writeTraversal(
    frame: mut<Frame>,
    source: Source,
    id: StatementRef,
    node: Traversal<Use, Suspension, ItemDelivery>,
): void {
    // A cursor stays in its home, because each step lends it again.
    const cursor = is<Cursor<Use>>(node.protocol);
    const input = cursor ? writeUse(frame, source, node.source) : writeWhole(frame, source, node.source);
    const collection = testInput(frame, source, node.source, input);
    const explicit = node.close !== null && is<Cursor<Use>>(node.protocol);
    if (explicit) {
        frame.enter();
    }
    const heading = request(frame, source, node, collection);
    loopBody(frame, source, id, node.body, node.onContinue);
    const body = frame.leave();
    const block = frame.link.tree.block(body);
    const jumped = frame.labels.lookup(id.position, 0) !== null;
    const exit = usedLabel(frame, id, false, node.label);
    const separate = !heading.controlled && jumped && exhaustionWork(frame, source, node);
    if (separate) {
        frame.enter();
    }
    const name = separate ? null : exit;
    if (heading.iterator !== null) {
        frame.statement(new ForOf(name, heading.iterator, heading.sequence, block, node.waiting !== null));
    } else {
        frame.statement(new Repeat(name, heading.test, null, block, heading.index));
    }
    if (!heading.controlled) {
        exhaust(frame, source, node);
    }
    if (separate) {
        const normal = frame.leave();
        const region = frame.link.tree.block(normal);
        frame.statement(new Group(exit, region));
    }
    if (explicit) {
        const statements = frame.leave();
        const main = frame.link.tree.block(statements);
        frame.enter();
        close(frame, source, node);
        const ends = frame.leave();
        const finalizer = frame.link.tree.block(ends);
        frame.finalize(main, finalizer);
    }
    complete(frame, source, node.onBreak);
}

function finalizerBlock(frame: mut<Frame>, source: Source, id: StatementRef): Block {
    const outer = frame.active;
    frame.active = id;
    const result = block(frame, source, id);
    frame.active = outer;
    return result;
}

export function writeProtected(frame: mut<Frame>, source: Source, id: StatementRef, node: Protected): void {
    const handler = node.handler;
    const catches = handler !== null && source.body.statement(handler.body).reachable;
    // The finalizer determines whether incoming edges must save a selector.
    const last = node.finalizer;
    let finalizer: Block | null = null;
    if (last !== null && source.body.statement(last).reachable) {
        frame.finalizerDepth.insert(last.position, 0, frame.handlers.count());
        finalizer = finalizerBlock(frame, source, last);
    }
    if (handler !== null && catches) {
        frame.handlers.append(handler.body.position);
    }
    const body = block(frame, source, node.body);
    let name: Id<Binding> | null = null;
    let caught: Block | null = null;
    if (handler !== null && catches) {
        const current = frame.handlers.pop();
        const bypass = frame.bypasses.lookup(current, 0);
        if (bypass !== null) {
            const initial = frame.link.tree.addExpression(new TruthLiteral(false));
            frame.statement(new Variable(new Id<Binding>(bypass), initial));
        }
        const guarded = node.offers.body;
        const error = handler.error;
        const boxed = error !== null && cell(source.program.types, binding(source.body, error));
        if (error !== null && !boxed) {
            name = frame.homes.name(error);
        } else if (boxed || guarded || bypass !== null) {
            name = frame.link.tree.bindings.add(new Binding("caught", 1));
        }
        frame.enter();
        if (bypass !== null && name !== null) {
            const test = reference(frame.link.tree, new Id<Binding>(bypass));
            const thrown = reference(frame.link.tree, name);
            frame.enter();
            frame.statement(new Raise(thrown));
            const failure = frame.leave();
            const rethrow = frame.link.tree.block(failure);
            frame.statement(new If(test, rethrow, null));
        }
        if (guarded && name !== null) {
            bypassClosed(frame, name);
        }
        if (boxed && error !== null && name !== null) {
            const given = reference(frame.link.tree, name);
            declare(frame, source, error, new Stored(given, null));
        }
        writeStatement(frame, source, handler.body);
        const items = frame.leave();
        caught = frame.link.tree.block(items);
    }
    if (caught !== null) {
        frame.statement(new Protect(body, new Caught(name, caught, finalizer)));
    } else if (finalizer !== null) {
        frame.finalize(body, finalizer);
    } else {
        frame.statement(new Group(null, body));
    }
    complete(frame, source, node.after);
}

export function writeReturnValue(frame: mut<Frame>, source: Source, id: StatementRef, node: ReturnValue<Use>): void {
    const value: borrow<Use | null> = node.value;
    if (value === null) {
        depart(frame, source, node.leave);
        const made = constructed(frame, source);
        frame.statement(new Return(made));
        return;
    }
    const raw = transferUse(frame, source, value);
    const contract = source.body.signature.result.type;
    const outputType = is<Task>(source.body.form) ? source.program.types.argument(contract, 0) : contract;
    const result = writeAs(frame, source, value, outputType, raw);
    const key = result.key;
    const output = frame.outputKey;
    if (key !== null && output !== null) {
        const keys = reference(frame.link.tree, output);
        const zero = integer(frame.link.tree, 0);
        const dest = frame.link.tree.addExpression(new Element(keys, zero));
        const write = frame.link.tree.addExpression(new Assign(dest, key));
        frame.effect(write);
    }
    arrive(frame, source, node, result, value.save);
}

export function writeThrowValue(frame: mut<Frame>, source: Source, id: StatementRef, node: ThrowValue<Use>): void {
    const error = writeUse(frame, source, node.error);
    arrive(frame, source, node, error, node.error.save);
}

export function writeBreakLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: BreakLoop): void {
    depart(frame, source, node.leave);
    jump(frame, source, node.loop, false);
}

export function writeContinueLoop(frame: mut<Frame>, source: Source, id: StatementRef, node: ContinueLoop): void {
    depart(frame, source, node.leave);
    jump(frame, source, node.loop, true);
}

export function writeCloseBody(frame: mut<Frame>, source: Source, id: StatementRef, node: CloseBody): void {
    depart(frame, source, node.leave);
    frame.statement(new Return(null));
}

export function writeOffer(frame: mut<Frame>, source: Source, id: StatementRef, node: Offer<Use, Suspension>): void {
    const item = writeUse(frame, source, node.value);
    const type = source.program.types.argument(source.body.signature.result.type, 0);
    const value = writeAs(frame, source, node.value, type, item);
    const waiting: borrow<Suspension> = node.waiting;
    if (is<AsyncSequence>(source.body.form)) {
        const event = eventAt(source.body, waiting.point);
        checkResults(frame, source, event);
    }
    complete(frame, source, node.transfer);
    suspend(frame, source, waiting);
    const offer = frame.link.tree.addExpression(new YieldValue(value.value));
    frame.enter();
    beginClose(frame);
    closePaused(frame, source, waiting);
    const end = frame.leave();
    if (end.count() === 0) {
        frame.effect(offer);
    } else {
        const resumed = frame.link.tree.bindings.add(new Binding("resumed", 1));
        const no = frame.link.tree.addExpression(new TruthLiteral(false));
        frame.statement(new Variable(resumed, no));
        const flag = reference(frame.link.tree, resumed);
        frame.enter();
        frame.effect(offer);
        const yes = frame.link.tree.addExpression(new TruthLiteral(true));
        const write = frame.link.tree.addExpression(new Assign(flag, yes));
        frame.effect(write);
        const items = frame.leave();
        const body = frame.link.tree.block(items);
        frame.enter();
        const closing = unary(frame.link.tree, operatorNot, flag);
        const cleanup = frame.link.tree.block(end);
        frame.statement(new If(closing, cleanup, null));
        const final = frame.leave();
        const after = frame.link.tree.block(final);
        frame.finalize(body, after);
    }
    resume(frame, source, waiting);
}

function selected(frame: mut<Frame>, source: Source, id: StatementRef): void {
    const row = source.body.statement(id);
    const kind: borrow<StatementKind<Use, Suspension, ItemDelivery>> = row.kind;
    if (is<Sequence>(kind)) {
        return writeSequence(frame, source, id, kind);
    }
    if (is<Evaluate<Use>>(kind)) {
        return writeEvaluate(frame, source, id, kind);
    }
    if (is<Declare<Use>>(kind)) {
        return writeDeclare(frame, source, id, kind);
    }
    if (is<Destructure<Use>>(kind)) {
        return writeDestructure(frame, source, id, kind);
    }
    if (is<PatternCheck<Use>>(kind)) {
        return writePatternCheck(frame, source, id, kind);
    }
    if (is<Store<Use>>(kind)) {
        return writeStore(frame, source, id, kind);
    }
    if (is<Update<Use>>(kind)) {
        return writeUpdate(frame, source, id, kind);
    }
    if (is<Split<Use>>(kind)) {
        return writeSplit(frame, source, id, kind);
    }
    if (is<Branch<Use>>(kind)) {
        return writeBranch(frame, source, id, kind);
    }
    if (is<Choose<Use>>(kind)) {
        return writeChoose(frame, source, id, kind);
    }
    if (is<Loop<Use>>(kind)) {
        return writeLoop(frame, source, id, kind);
    }
    if (is<Traversal<Use, Suspension, ItemDelivery>>(kind)) {
        return writeTraversal(frame, source, id, kind);
    }
    if (is<Protected>(kind)) {
        return writeProtected(frame, source, id, kind);
    }
    if (is<ReturnValue<Use>>(kind)) {
        return writeReturnValue(frame, source, id, kind);
    }
    if (is<ThrowValue<Use>>(kind)) {
        return writeThrowValue(frame, source, id, kind);
    }
    if (is<BreakLoop>(kind)) {
        return writeBreakLoop(frame, source, id, kind);
    }
    if (is<ContinueLoop>(kind)) {
        return writeContinueLoop(frame, source, id, kind);
    }
    if (is<CloseBody>(kind)) {
        return writeCloseBody(frame, source, id, kind);
    }
    if (is<Offer<Use, Suspension>>(kind)) {
        return writeOffer(frame, source, id, kind);
    }
    throw new Error("Unknown selected statement");
}

export function block(frame: mut<Frame>, source: Source, id: StatementRef): Block {
    frame.enter();
    writeStatement(frame, source, id);
    const items = frame.leave();
    return frame.link.tree.block(items);
}

function selectedAddress(frame: mut<Frame>, source: Source, use: Use, direct: boolean): Address {
    const inline = direct && is<SelectOnly>(use.access) && quiet(frame, source, use.observe) && use.convert === null;
    if (inline) {
        frame.direct.insert(use.expression.position, 0, takesOriginal);
    }
    const selected = writeUse(frame, source, use);
    const key = selected.key;
    if (inline && key !== null && frame.link.tree.isName(selected.value) && frame.link.tree.isName(key)) {
        return new Address(selected.value, key, null, null);
    }
    return selectPlace(frame, source, use, selected);
}

// `continue` leaves with its own ends, so it also skips the ends of a body that completes.
export function loopBody(
    frame: mut<Frame>,
    source: Source,
    id: StatementRef,
    body: StatementRef,
    onContinue: Point,
): void {
    const outerBreak = frame.breakTarget;
    const outerContinue = frame.continueTarget;
    frame.breakTarget = id;
    frame.continueTarget = id;
    frame.enter();
    writeStatement(frame, source, body);
    frame.breakTarget = outerBreak;
    frame.continueTarget = outerContinue;
    complete(frame, source, onContinue);
    const items = frame.leave();
    const step = usedLabel(frame, id, true, null);
    if (step !== null) {
        const code = frame.link.tree.block(items);
        frame.statement(new Group(step, code));
        return;
    }
    for (let i: uint32 = 0; i < items.count(); i += 1) {
        frame.include(items.at(i));
    }
}

function simple(node: Choose<Use>): boolean {
    for (let i: uint32 = 0; i < rowCount(node.arms); i += 1) {
        const arm = rowAt(node.arms, i);
        if (arm.guard !== null || (rowCount(arm.keys) !== 0 && arm.constants === null)) {
            return false;
        }
    }
    return true;
}

function guarded(frame: mut<Frame>, source: Source, node: Choose<Use>): void {
    const miss = node.miss;
    let rest: Block | null = miss === null ? null : block(frame, source, miss);
    for (let i = rowCount(node.arms); i > 0; i -= 1) {
        const arm = rowAt(node.arms, i - 1);
        if (rowCount(arm.keys) !== 0) {
            const body = terminalMiss(node, i - 1) ? null : block(frame, source, arm.body);
            rest = comparison(frame, source, arm, body, rest);
        }
    }
    if (rest !== null) {
        frame.statement(new Group(null, rest));
    }
}

function restValue(frame: mut<Frame>, shape: Shape, value: ExpressionId, first: uint32): ExpressionId {
    const count = integer(frame.link.tree, first);
    let args = new IdList<Expression>();
    if (is<ListShape>(shape)) {
        if (first !== 0) {
            if (shape.packed) {
                args.append(value);
                args.append(count);
                const drop = frame.link.invoke(runtimeDropBytes, args);
                frame.effect(drop);
            } else {
                args.append(integer(frame.link.tree, 0));
                args.append(count);
                const drop = invokeMember(frame.link.tree, value, "splice", args);
                frame.effect(drop);
            }
        }
        return value;
    }
    args.append(count);
    const tail = invokeMember(frame.link.tree, value, "slice", args);
    if (is<ArrayShape>(shape) && shape.packed) {
        return frame.link.invoke1(runtimeMakeBytes, tail);
    }
    if (is<ArrayShape>(shape) && shape.half) {
        const array = frame.link.tree.addExpression(intrinsicArray);
        let inputs = new IdList<Expression>();
        inputs.append(tail);
        return invokeMember(frame.link.tree, array, "from", inputs);
    }
    return tail;
}

function skippedItems(
    frame: mut<Frame>,
    value: ExpressionId,
    positions: IdList<Expression>,
    rest: boolean,
): ExpressionId {
    let args = new IdList<Expression>();
    args.append(value);
    args.append(list(frame.link.tree, positions));
    return frame.link.invoke(rest ? runtimeGaps : runtimeLeaveOut, args);
}
