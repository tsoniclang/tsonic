import { proofRows, proofOperation, proofBody } from "../../lowering/proof.tsonic.js";
import { wholeSlot } from "../../../src/core/bodies/fillers.js";
import { ArrayBuild, Begin, Join, Widen } from "../../../src/core/operations/build.js";
import {
    listAppend,
    ListAction,
    MachineTarget,
    slicePart,
    listPush,
    SliceAction,
} from "../../../src/core/operations/machine.js";
import { Call, type Target } from "../../../src/core/operations/call.js";
import { Choose, Leave, ReturnExit, Scope } from "../../../src/core/operations/control.js";
import { Borrow, Copy, Move, Write } from "../../../src/core/operations/transfer.js";
import {
    Arm,
    Facts,
    neverFails,
    type Verified,
    None,
    OperationFacts,
    Outcome,
    Use,
    UseDetails,
    useEnd,
} from "../../../src/core/bodies/verified.js";
import { appendText, createText, finishText } from "../../../src/platform/unicode.js";
import type { Program } from "../../../src/program/rows/program.js";
import { Id } from "../../../src/base/identity/id.js";
import { OperationRow } from "../../../src/core/operations/operation.js";
import { Error, is, move, type borrow, type mut, type uint32 } from "../../../src/platform/core.js";
import { BindingRef, ExpressionRef } from "../../../src/core/bodies/structure.js";
import {
    AppendRange,
    Call as InvocationExpression,
    Construct,
    Projection,
    Read,
    Wait,
} from "../../../src/core/bodies/expressions.js";
import type { Child, Pause } from "../../../src/core/bodies/links.js";
import { appendRow, createList, rowAt, rowCount } from "../../../src/platform/list.js";
import type { Assembly } from "../../../src/program/rows/program.js";
import { Host, type Invocation, type SelectedBody } from "../../../src/program/targets/control/bodies.js";
import type { Use as Operand } from "../../../src/program/targets/control/events.js";
import {
    ById,
    type Choice,
    type Entry,
    select,
    SelectionIssue,
} from "../../../src/program/targets/publication/select.js";
import { fillPrefixes } from "../../../src/verify/places/prefixes.js";
import { ticketProgram } from "../../program/ownership/ticket.tsonic.js";
import { failingTicketProgram } from "../../program/ownership/ending.tsonic.js";

export function placedTicket(failure: boolean): boolean {
    const program = failure ? failingTicketProgram() : ticketProgram();
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    const tree = code.body.structure();
    const call = tree.link(new Id<OperationRow>(4)).point;
    const guard = tree.link(new Id<OperationRow>(5)).point;
    const request = tree.link(new Id<OperationRow>(10)).point;
    const wait = tree.link(new Id<OperationRow>(11)).point;
    const task = request.node;
    const owner = wait.node;
    if (!is<ExpressionRef>(task) || !is<ExpressionRef>(owner) || task.position === owner.position) {
        return false;
    }
    const row = rowAt(tree.expressions, owner.position);
    if (!is<Wait<Child, Pause>>(row.kind) || row.kind.task.expression.position !== task.position) {
        return false;
    }
    const from = call.node;
    const test = guard.node;
    const frame = code.frameRow(new Id<Frame>(0));
    return (
        is<ExpressionRef>(from) &&
        is<ExpressionRef>(test) &&
        from.position === test.position &&
        call.phase < guard.phase &&
        code.uses(new Id<OperationRow>(5)).count === 1 &&
        row.kind.waiting.suspend.phase === wait.phase &&
        frame.point.position === 11 &&
        frame.outstanding !== null
    );
}

export function ticketPrefixes(failure: boolean): boolean {
    const program = failure ? failingTicketProgram() : ticketProgram();
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    let facts = new Facts(neverFails);
    fillPrefixes(code.body, facts);
    return facts.prefix.count() === 14 && facts.prefixes.count() === 0 && facts.sources.count() === 0;
}

function part(code: Verified, id: Id<OperationRow>): string {
    const op = code.body.row(id).operation;
    if (is<ArrayBuild>(op)) {
        return "build";
    }
    if (is<Join>(op)) {
        return "join";
    }
    if (is<Copy>(op)) {
        return "copy";
    }
    if (is<Borrow>(op)) {
        return "borrow";
    }
    if (is<Move>(op)) {
        return "move";
    }
    if (is<Widen>(op)) {
        return "widen";
    }
    if (is<Choose>(op)) {
        return "choose";
    }
    if (is<Write>(op)) {
        return "write";
    }
    if (!is<Call>(op)) {
        return "other";
    }
    const target = op.target;
    if (!is<MachineTarget>(target)) {
        return "other";
    }
    const action = target.operation;
    if (is<SliceAction>(action) && slicePart.same(action.action)) {
        return "part";
    }
    if (!is<ListAction>(action)) {
        return "other";
    }
    return listPush.same(action.action) ? "push" : listAppend.same(action.action) ? "append" : "other";
}

export function partCount(program: Program): uint32 {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    let count: uint32 = 0;
    for (let i: uint32 = 0; i < code.body.rows.operations.count(); i += 1) {
        if (part(code, new Id<OperationRow>(i)) === "part") {
            count += 1;
        }
    }
    return count;
}

function spreadSource(code: Verified, range: AppendRange<Child>): string {
    const tree = code.body.structure();
    const node = rowAt(tree.expressions, range.source.expression.position);
    let source = range.source.expression;
    if (!range.whole) {
        if (!is<InvocationExpression<Child, Target>>(node.kind)) {
            throw new Error("Expected the written slice");
        }
        const target = node.kind.target;
        if (
            !is<MachineTarget>(target) ||
            !is<SliceAction>(target.operation) ||
            !slicePart.same(target.operation.action) ||
            rowCount(node.kind.inputs) !== 2
        ) {
            throw new Error("Expected the written slice with its lower bound");
        }
        source = rowAt(node.kind.inputs, 0).expression;
    } else if (is<Projection<Child>>(node.kind)) {
        source = node.kind.base.expression;
    }
    const read = rowAt(tree.expressions, source.position);
    if (!is<Read>(read.kind) || !is<BindingRef>(read.kind.root)) {
        throw new Error("Expected a list binding");
    }
    const name = rowAt(tree.bindings, read.kind.root.position).name;
    if (name === null) {
        throw new Error("Spread lost its original binding");
    }
    return name;
}

function ranges(code: Verified): string {
    const tree = code.body.structure();
    let result = createText();
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        const expression = rowAt(tree.expressions, i);
        if (!is<Construct<Child>>(expression.kind)) {
            continue;
        }
        for (let j: uint32 = 0; j < rowCount(expression.kind.parts); j += 1) {
            const range = rowAt(expression.kind.parts, j);
            if (is<AppendRange<Child>>(range)) {
                appendText(result, range.whole ? " whole " : " slice ");
                appendText(result, spreadSource(code, range));
            }
        }
    }
    return finishText(result);
}

export function constructionTrace(program: Program): string {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    let result = createText();
    for (let i: uint32 = 0; i < code.body.rows.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        if (!is<Write>(code.body.row(id).operation)) {
            continue;
        }
        const steps = code.prefix(id);
        if (steps.count === 0) {
            continue;
        }
        appendText(result, "[");
        for (let j: uint32 = 0; j < steps.count; j += 1) {
            const row = code.prefixRow(code.at(steps, j));
            appendText(result, part(code, row.step));
            if (row.canGive) {
                appendText(result, "+");
            }
            for (let k: uint32 = 0; k < row.sources.count; k += 1) {
                const source = code.source(code.at(row.sources, k));
                if (is<Arm>(source)) {
                    appendText(result, source.yes ? ":yes" : ":no");
                } else {
                    appendText(result, ":");
                    appendText(result, part(code, source.step));
                }
            }
            appendText(result, " ");
        }
        appendText(result, "]");
    }
    appendText(result, ranges(code));
    return finishText(result);
}

import { InputSlot, localSlot, resultSlot, Slot, temporarySlot } from "../../../src/core/storage/slot.js";
import { Normal, ResolvedEffect } from "../../../src/core/bodies/ways.js";
import {
    Possible,
    Replace,
    FirstStore,
    Conditional,
    Occupied,
    Action,
    type ActionId,
    Flag,
    type FlagChange,
    type LivePlace,
    Release,
    RemainingParts,
    RunEnd,
    Select,
    Whole,
    always,
    reverseDeclaration,
    Completed,
    Impossible,
    Next,
    Route,
    Start,
    type Waiting,
    Support,
    SupportDetails,
} from "../../../src/core/bodies/release.js";

// Only source writes to x. A synthetic copy, pending result or temporary is
// independent of the occupancy of the storage under test.
export function stores(program: Program): string {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    let result = createText();
    for (let i: uint32 = 0; i < code.body.rows.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        const op = code.body.row(id).operation;
        if (!is<Write>(op)) {
            continue;
        }
        const root = code.body.place(op.place).root;
        if (!is<Id<Slot>>(root)) {
            continue;
        }
        const name = code.body.slot(root).name;
        if (name === null || name.text === null || name.text !== "x") {
            continue;
        }
        const starts = code.starts(id);
        for (let j: uint32 = 0; j < starts.count; j += 1) {
            const start = code.at(starts, j);
            if (!is<Replace>(code.start(start).site) || !is<Possible>(code.answer(start))) {
                continue;
            }
            const prior = code.replaced(start);
            if (is<Conditional>(prior)) {
                const flag = code.flag(prior.flag);
                if (
                    flag.start ||
                    flag.changes.count === 0 ||
                    !is<Occupied>(code.replacement(prior.yes)) ||
                    !is<FirstStore>(code.replacement(prior.no))
                ) {
                    return "invalid conditional replacement";
                }
                appendText(result, "C");
            } else {
                appendText(result, is<FirstStore>(prior) ? "F" : "O");
            }
        }
    }
    return finishText(result);
}

import { IdList } from "../../../src/base/identity/list.js";
import { Body, Result } from "../../../src/core/bodies/body.js";
import { rootScope, ScopeMark } from "../../../src/core/storage/marks.js";
import { Place, type PlaceId, type Step } from "../../../src/core/storage/place.js";
import { Run, type BodyPool, type VerifiedPool } from "../../../src/core/storage/run.js";
import { mutablePassing, ownedPassing } from "../../../src/types/rows/type-rows.js";
import { askRight, Course } from "../../../src/verify/effects/course.js";
import { Effects } from "../../../src/verify/effects/effects.js";
import {
    compareAccess,
    compareParent,
    compareRetained,
    compareTransfer,
    Comparisons,
} from "../../../src/verify/places/demands.js";
import { solveComparisons } from "../../../src/verify/places/overlap.js";
import { Records } from "../../../src/verify/places/records.js";
import { verifyComparisons } from "../../../src/verify/state/evidence.js";
import {
    afterOperation,
    beforeOperation,
    completedRoute,
    enteringBody,
    Points,
} from "../../../src/verify/state/recording.js";
import { addField, addType, Answers, at, typeAt, Types } from "../model.tsonic.js";

function copiedInputs(size: uint32): Body {
    let rows = proofRows();
    rows.scopes.add(new ScopeMark());
    let slots = new IdList<Slot>();
    let ids = new IdList<OperationRow>();
    for (let i: uint32 = 0; i < 2; i += 1) {
        const slot = rows.slots.add(new Slot(new InputSlot(i), typeAt(0), ownedPassing, null, rootScope()));
        slots.append(slot);
        rows.places.add(new Place(slot, new Run<Step, BodyPool>(0, 0), typeAt(0)));
    }
    for (let i: uint32 = 0; i < size; i += 1) {
        const result = rows.slots.add(new Slot(temporarySlot, typeAt(0), ownedPassing, null, rootScope()));
        ids.append(proofOperation(rows, new OperationRow(at(i), new Copy(result, new Id<Place>(i % 2)))));
    }
    const block = rows.block(ids);
    const inputs = rows.pool.run(slots);
    return proofBody(move(rows), inputs, new Run<Slot, BodyPool>(0, 0), null, block);
}

// At the last point each even copy came from input zero, each odd copy
// from one. No other copy in the intervening suffix can change the pair.
export function copyComparisons(size: uint32): uint32 {
    const body = copiedInputs(size);
    let types = new Types();
    addType(types, "nothing", false, "");
    const evidence = new Answers("", types, "");
    const effects = new Effects(0);
    const course = new Course(body, effects, evidence, askRight);
    let records = new Records(body, evidence, true, null);
    let point = records.points.point(0, enteringBody, 0);
    for (let i: uint32 = 0; i < size; i += 1) {
        const before = records.points.point(i, beforeOperation, 0);
        records.points.edge(point, before, completedRoute, null);
        point = records.points.point(i, afterOperation, 0);
        records.points.edge(before, point, completedRoute, null);
    }
    for (let i: uint32 = 0; i < size; i += 1) {
        records.comparisons.ask(point, i + 2, 1, compareParent);
    }
    solveComparisons(course, records);
    verifyComparisons(records.points, records.comparisons);
    for (let i: uint32 = 0; i < size; i += 1) {
        const id = records.comparisons.request(point, i + 2, 1, compareParent);
        if (!records.comparisons.paired(id, i % 2, 1) || records.comparisons.paired(id, 1 - (i % 2), 1)) {
            return 0;
        }
    }
    return records.comparisons.count();
}

// Every request must account for its immediate edge, even after its
// supplier changes. Register the entire chain before the seed.
export function comparisonChain(count: uint32): boolean {
    let table = new Comparisons();
    const first = table.ask(0, 3, 4, compareParent);
    let last = first;
    for (let i: uint32 = 0; i < count; i += 1) {
        const next = table.ask(i + 1, 3, 4, compareParent);
        table.require(last, i + 7, next);
        last = next;
    }
    table.seed(last, 1);
    table.offer(last, 3, 4);
    if (!table.solve() || !table.paired(first, 3, 4) || table.paired(first, 4, 3)) {
        return false;
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        if (!table.accounts(i, i + 7) || table.accounts(i, i + 8)) {
            return false;
        }
    }
    table.reopen(last);
    if (table.settledAt(0) || table.solve()) {
        return false;
    }
    table.exclude(last, 1, 0);
    if (!table.solve() || table.paired(first, 3, 4)) {
        return false;
    }
    const proof = table.exclusion(last, 1);
    if (proof === null || proof !== 0) {
        return false;
    }
    if (table.exclusion(first, 7) !== null) {
        return false;
    }
    table.reopen(first);
    table.seed(first, 6);
    table.offer(first, 4, 3);
    if (table.solve()) {
        return false;
    }
    table.require(first, 7, last);
    return table.solve() && table.paired(first, 4, 3) && !table.paired(last, 4, 3);
}

export function comparisonCycle(sameEdge: boolean): boolean {
    let table = new Comparisons();
    const a = table.ask(0, 3, 4, compareParent);
    const b = table.ask(1, 3, 4, compareParent);
    const c = table.ask(2, 3, 4, compareParent);
    table.require(a, 0, b);
    table.require(b, 1, a);
    if (table.solve()) {
        return false;
    }
    table.seed(c, 2);
    table.offer(c, 4, 5);
    if (table.solve()) {
        return false;
    }
    table.rename(b, sameEdge ? 1 : 3, c, 9, null);
    if (!table.solve() || !table.paired(a, 9, 5) || table.paired(a, 4, 5)) {
        return false;
    }
    if (!table.accounts(1, 1) || table.accounts(1, 3) === sameEdge) {
        return false;
    }
    table.require(c, 4, a);
    return table.solve() && table.paired(c, 4, 5) && table.paired(c, 9, 5) && !table.paired(a, 4, 5);
}

import { Continuations } from "../../../src/verify/checks/continuations.js";

export function sameVisits(): boolean {
    const body = copiedInputs(8);
    let full = new Continuations(body, true);
    let local = new Continuations(body, false);
    for (let i: uint32 = 0; i < 8; i += 1) {
        const op = new Id<OperationRow>(i);
        full.before(op);
        local.before(op);
        if (full.here !== local.here || full.points.incoming(full.here) !== 1) {
            return false;
        }
        full.finished(op);
        local.finished(op);
        if (full.here !== local.here || full.points.incoming(full.here) !== 1) {
            return false;
        }
    }
    if (full.points.count() !== 17 || local.points.count() !== 17) {
        return false;
    }
    for (let i: uint32 = 0; i < 17; i += 1) {
        if (full.points.phase(i) !== local.points.phase(i) || full.points.site(i) !== local.points.site(i)) {
            return false;
        }
        if (full.points.frame(i) !== local.points.frame(i)) {
            return false;
        }
    }
    const nested = local.points.point(7, beforeOperation, 1);
    return (
        nested === 17 &&
        local.points.point(7, beforeOperation, 0) === 15 &&
        local.points.point(7, afterOperation, 0) === 16 &&
        local.points.point(7, beforeOperation, 1) === nested
    );
}

export function unrecordedPredecessors(): uint32 {
    let points = new Points(false);
    const entry = points.point(0, enteringBody, 0);
    return points.incoming(entry);
}

import { Edge, wayCompleted, wayFailed } from "../../../src/core/bodies/edge.js";
import { Origin, roleImplicitCopy } from "../../../src/core/storage/origin.js";

// The suffix ends an owner that carries a mutable grant to the tested
// backing. Its own place is disjoint from the supplying read.
function suffix(facts: mut<Facts>, owner: PlaceId, backing: PlaceId): ActionId {
    const scope = rootScope();
    const flags = new Run<FlagChange, VerifiedPool>(0, 0);
    const flag = facts.flags.add(new Flag(scope, true, flags));
    const none = new Impossible(facts.proofs.add(new ResolvedEffect()));
    const finish = facts.releases.add(new Release(owner, typeAt(0), always, false, false));
    const end = facts.actions.add(new Action(scope, new RunEnd(finish), null, none, flags));
    const choice = facts.actions.add(new Action(scope, new Select(flag, null, null), end, none, flags));
    const details = new SupportDetails(null, new Run<Step, VerifiedPool>(0, 0), false, false);
    const support = facts.supports.add(new Support(owner, backing, mutablePassing, details, null));
    const access = new UseDetails(
        new None(),
        ownedPassing,
        facts.pool.single(support),
        new Run<Start, VerifiedPool>(0, 0),
    );
    const use = facts.uses.add(new Use(end, 0, useEnd, owner, access));
    facts.actionUses.append(facts.pool.single(use));
    facts.actionUses.append(new Run<Use, VerifiedPool>(0, 0));
    return choice;
}

// A Select on the completed edge has a common suffix after either arm.
// Only its last end touches the prefix when the stored place is selected.
export function prefixAfterSelect(same: boolean): boolean {
    let rows = proofRows();
    const scope = rows.scopes.add(new ScopeMark());
    const value = rows.slots.add(new Slot(new InputSlot(0), typeAt(0), ownedPassing, null, scope));
    const other = rows.slots.add(new Slot(new InputSlot(1), typeAt(0), ownedPassing, null, scope));
    const copy = rows.slots.add(new Slot(temporarySlot, typeAt(0), ownedPassing, null, scope));
    const result = rows.slots.add(new Slot(temporarySlot, typeAt(0), ownedPassing, null, scope));
    const place = rows.places.add(new Place(value, new Run<Step, BodyPool>(0, 0), typeAt(0)));
    const sibling = rows.places.add(new Place(other, new Run<Step, BodyPool>(0, 0), typeAt(0)));
    const changed = same ? place : sibling;
    const read = proofOperation(
        rows,
        new OperationRow(new Origin(at(0).node, roleImplicitCopy), new Copy(copy, place)),
    );
    const item = rows.taken.add(copy);
    const parts = rows.pool.single(item);
    const join = proofOperation(rows, new OperationRow(at(1), new Join(result, parts)));
    const write = proofOperation(rows, new OperationRow(at(2), new Write(place, result, null)));
    let ids = new IdList<OperationRow>();
    ids.append(read);
    ids.append(join);
    ids.append(write);
    const block = rows.block(ids);
    const body = proofBody(move(rows), new Run<Slot, BodyPool>(0, 0), new Run<Slot, BodyPool>(0, 0), null, block);
    let facts = new Facts(neverFails);
    const choice = suffix(facts, sibling, changed);
    const first = facts.starts.add(new Start(new Edge(read, wayCompleted), null, null));
    const last = facts.starts.add(new Start(new Replace(write), null, null));
    facts.answers.append(new Possible(facts.routes.add(new Route(new Normal(), choice, new Next(join)))));
    facts.answers.append(new Possible(facts.routes.add(new Route(new Normal(), null, new Completed(write)))));
    const occupied = facts.parts.add(new RemainingParts(value, new Whole(), reverseDeclaration));
    facts.replaced.append(null);
    facts.replaced.append(facts.replacements.add(new Occupied(occupied)));
    const reached = new Outcome(true, false, true);
    const live = new Run<LivePlace, VerifiedPool>(0, 0);
    const waits = new Run<Waiting, VerifiedPool>(0, 0);
    const empty = new Run<Use, VerifiedPool>(0, 0);
    facts.operations.append(new OperationFacts(reached, facts.pool.single(first), live, waits, empty));
    facts.operations.append(new OperationFacts(reached, new Run<Start, VerifiedPool>(0, 0), live, waits, empty));
    facts.operations.append(new OperationFacts(reached, facts.pool.single(last), live, waits, empty));
    fillPrefixes(body, facts);
    return facts.prefixes.at(facts.pool.at(facts.prefix.at(write), 1)).canGive;
}

// Exactly the same point and ordered positions participate in four different
// checks. A result registered for one check cannot settle another.
export function distinctQuestions(): boolean {
    let table = new Comparisons();
    const transfer = table.ask(7, 1, 1, compareTransfer);
    const parent = table.ask(7, 1, 1, compareParent);
    const access = table.ask(7, 1, 1, compareAccess);
    const retained = table.ask(7, 1, 1, compareRetained);
    if (table.count() !== 4 || !table.ask(7, 1, 1, compareParent).same(parent)) {
        return false;
    }
    table.exclude(transfer, 3, 1);
    table.exclude(parent, 3, 2);
    if (table.solve()) {
        return false;
    }
    table.seed(access, 3);
    table.offer(access, 1, 1);
    if (table.solve()) {
        return false;
    }
    table.exclude(retained, 3, 4);
    if (!table.solve()) {
        return false;
    }
    return (
        table.request(7, 1, 1, compareTransfer).same(transfer) &&
        table.request(7, 1, 1, compareParent).same(parent) &&
        table.request(7, 1, 1, compareAccess).same(access) &&
        table.request(7, 1, 1, compareRetained).same(retained) &&
        table.paired(access, 1, 1) &&
        !table.paired(transfer, 1, 1) &&
        !table.paired(parent, 1, 1) &&
        !table.paired(retained, 1, 1)
    );
}

import { Counter } from "../../../src/diagnostics/counter.js";
import { budgetWork } from "../../../src/diagnostics/dimensions.js";
import { Reports } from "../../../src/diagnostics/reports.js";
import { AnalysisLimits, EvaluationLimits, ProjectLimits, SourceLimits } from "../../../src/source/limits.js";
import { Forward } from "../../../src/verify/checks/forward.js";
import { Ownership } from "../../../src/verify/checks/ownership.js";
import { Suppliers } from "../../../src/verify/effects/suppliers.js";
import { Fallible } from "../../../src/verify/obligations/fallible.js";
import { conditionsOf } from "../../../src/verify/places/conditions.js";
import { empty, full, type State } from "../../../src/verify/state/state.js";
import type { Subject } from "../../../src/verify/state/subjects.js";

// Two live locals, one with a known field. A failed result loses only
// its slot and field. A normal scope end also clears the other local.
export function chargeEnd(budget: uint32, loss: boolean, part: boolean, changes: uint32): boolean {
    let rows = proofRows();
    rows.scopes.add(new ScopeMark());
    const scope = rows.scopes.add(new ScopeMark());
    const first = rows.slots.add(new Slot(localSlot, typeAt(0), ownedPassing, null, scope));
    const second = rows.slots.add(new Slot(localSlot, typeAt(1), ownedPassing, null, scope));
    let ids = new IdList<OperationRow>();
    const inner = rows.block(ids);
    const end = proofOperation(rows, new OperationRow(at(3), new Scope(scope, inner)));
    ids.append(end);
    const block = rows.block(ids);
    const body = proofBody(move(rows), new Run<Slot, BodyPool>(0, 0), new Run<Slot, BodyPool>(0, 0), null, block);
    let types = new Types();
    addType(types, "nothing", false, "");
    addField(types, 1, "owned");
    addType(types, "nothing", false, "");
    const evidence = new Answers("", types, "");
    const effects = new Effects(0);
    const course = new Course(body, effects, evidence, askRight);
    const limits = new ProjectLimits(
        new SourceLimits(1, 1000, 1000, 100),
        new AnalysisLimits(128, 10000, 100),
        new EvaluationLimits(100, 100, 1000),
    );
    let setup = new Reports(limits, new Counter(budgetWork, 10000));
    const conditions = conditionsOf(course, course.fillers, setup);
    if (conditions === null) {
        return false;
    }
    const suppliers = new Suppliers(course.body.rows, course.fillers);
    let fallible = new Fallible(course, suppliers);
    let rule = new Ownership(course, fallible, conditions, course.fillers, null);
    let walk = new Forward<Subject, State>(body, conditions, true);
    const slot = rule.records.subjects.slot(first);
    walk.facts.set(slot, full());
    walk.facts.set(rule.records.subjects.slot(second), full());
    if (part) {
        walk.facts.set(rule.records.subjects.field(slot, 0), empty());
    }
    const before = walk.facts.mark();
    let reports = new Reports(limits, new Counter(budgetWork, budget));
    const ok = loss
        ? rule.lose(walk.facts, scope, new Edge(end, wayFailed), first, reports)
        : rule.forget(walk.facts, scope, end, reports);
    if (ok !== (changes !== 0) || ok === reports.stopped()) {
        return false;
    }
    if (rule.records.returns.loses(end) !== (loss && ok)) {
        return false;
    }
    if (ok && reports.spend(1)) {
        return false;
    }
    return walk.facts.logged() === before + changes && walk.facts.mark() === before + changes;
}

import { OwnerStep } from "../../../src/verify/places/lists.js";
import { Departure } from "../../../src/verify/places/journal.js";

// A constructor with a whole receiver (no fields) and one owned input.
// If input cleanup fails, the receiver has not reached the caller.
export function receiverOnFailure(fails: boolean): boolean {
    let rows = proofRows();
    const root = rows.scopes.add(new ScopeMark());
    const input = rows.slots.add(new Slot(new InputSlot(0), typeAt(0), ownedPassing, null, root));
    const result = rows.slots.add(new Slot(resultSlot, typeAt(1), ownedPassing, null, root));
    let ids = new IdList<OperationRow>();
    ids.append(proofOperation(rows, new OperationRow(at(0), new Begin(result, typeAt(1)))));
    const leave = proofOperation(rows, new OperationRow(at(1), new Leave(new ReturnExit(result))));
    ids.append(leave);
    const block = rows.block(ids);
    const inputs = rows.pool.single(input);
    const body = proofBody(
        move(rows),
        inputs,
        new Run<Slot, BodyPool>(0, 0),
        new Result(typeAt(1), ownedPassing),
        block,
    );
    let types = new Types();
    addType(types, "release", false, fails ? "unreliable" : "");
    addType(types, "release", false, "");
    const evidence = new Answers("", types, "");
    const effects = new Effects(0);
    const course = new Course(body, effects, evidence, askRight);
    const limits = new ProjectLimits(
        new SourceLimits(1, 1000, 1000, 100),
        new AnalysisLimits(128, 10000, 100),
        new EvaluationLimits(100, 100, 1000),
    );
    let reports = new Reports(limits, new Counter(budgetWork, 10000));
    const conditions = conditionsOf(course, course.fillers, reports);
    if (conditions === null) {
        return false;
    }
    const suppliers = new Suppliers(course.body.rows, course.fillers);
    let fallible = new Fallible(course, suppliers);
    let rule = new Ownership(course, fallible, conditions, course.fillers, null);
    let walk = new Forward<Subject, State>(body, conditions, true);
    rule.begin(walk.facts);
    if (!walk.run(course, rule, reports) || reports.stopped() || rule.records.returns.loses(leave)) {
        return false;
    }
    let ended = false;
    let delivered = false;
    for (let i: uint32 = 0; i < rule.records.journal.count(); i += 1) {
        const row = rule.records.journal.at(i);
        if (!is<Departure>(row) || !row.edge.operation.same(leave)) {
            continue;
        }
        const list = rule.records.lists.at(row.releases);
        const id = list.step;
        if (id === null || list.rest === null || list.rest.position !== 0 || !row.scope.same(root)) {
            return false;
        }
        const step = rule.records.lists.step(id);
        if (!is<OwnerStep>(step) || step.flagged) {
            return false;
        }
        if (row.edge.way.same(wayFailed)) {
            if (ended || !step.subject.same(rule.records.subjects.slot(result))) {
                return false;
            }
            ended = true;
        } else {
            if (delivered || !step.subject.same(rule.records.subjects.slot(input))) {
                return false;
            }
            delivered = true;
        }
    }
    return delivered && ended === fails;
}

import {
    Always,
    Caller,
    CallerError,
    descendingIndex,
    EndRemaining,
    Frame,
    Install,
    Lose,
    Range,
    Shorten,
} from "../../../src/core/bodies/release.js";
import { Value } from "../../../src/core/bodies/ways.js";
import { Await } from "../../../src/core/operations/control.js";

// If the loss is conditional, the store must set its flag and the loss
// must clear it, including when ending the held result fails.
function selectedLoss(code: Verified, first: ActionId, result: Value): ActionId | null {
    const action = code.action(first);
    const select = action.work;
    if (!is<Select>(select)) {
        return first;
    }
    if (action.then !== null || select.no !== null || select.yes === null) {
        return null;
    }
    const flag = code.flag(select.flag);
    if (flag.start || flag.changes.count !== 2) {
        return null;
    }
    let set = false;
    let clear = false;
    for (let i: uint32 = 0; i < flag.changes.count; i += 1) {
        const change = code.change(code.at(flag.changes, i));
        const at = change.at;
        if (!is<Id<Action>>(at) || change.unless !== null) {
            return null;
        }
        if (!change.value) {
            clear = at.same(select.yes);
        } else {
            const work = code.action(at).work;
            if (!is<Install>(work)) {
                return null;
            }
            const place = code.body.place(work.place);
            set = is<Id<Slot>>(place.root) && place.root.same(result.slot) && place.steps.count === 0;
        }
    }
    return set && clear ? select.yes : null;
}

// The return is owned by the caller if ending a succeeds. Only the failure
// route may consume b, and neither outcome of that loss can consume it again.
export function lossAfterEnd(program: Program): boolean {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    let seen = false;
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const start = new Id<Start>(i);
        const answer = code.answer(start);
        if (!is<Possible>(answer)) {
            continue;
        }
        const route = code.route(answer.route);
        const delivered = route.to;
        if (!is<Caller>(delivered)) {
            continue;
        }
        if (seen || !is<Value>(delivered.result) || route.first === null) {
            return false;
        }
        const end = code.action(route.first);
        if (!is<RunEnd>(end.work) || end.then !== null || !is<Possible>(end.failure)) {
            return false;
        }
        const failed = code.route(end.failure.route);
        if (!is<CallerError>(failed.to) || failed.first === null) {
            return false;
        }
        const selected = selectedLoss(code, failed.first, delivered.result);
        if (selected === null) {
            return false;
        }
        const loss = code.action(selected);
        const work = loss.work;
        if (!is<Lose>(work) || !is<Value>(work.result) || !work.result.slot.same(delivered.result.slot)) {
            return false;
        }
        if (loss.then !== null || (is<Possible>(loss.failure) && code.route(loss.failure.route).first !== null)) {
            return false;
        }
        seen = true;
    }
    return seen;
}

// The range records the actual shortening call and its saved receiver.
// After the range reports failure there is no second traversal of it.
export function oneRange(program: Program): boolean {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    let seen = false;
    for (let i: uint32 = 0; i < code.startCount(); i += 1) {
        const id = new Id<Start>(i);
        const site = code.start(id).site;
        if (!is<Shorten>(site)) {
            continue;
        }
        const answer = code.answer(id);
        if (seen || !is<Possible>(answer)) {
            return false;
        }
        const first = code.route(answer.route).first;
        if (first === null) {
            return false;
        }
        const end = code.action(first);
        const work = end.work;
        if (!is<EndRemaining>(work) || end.then !== null || !is<Possible>(end.failure)) {
            return false;
        }
        const parts = code.remaining(work.parts);
        const call = code.body.row(site.call).operation;
        if (!is<Call>(call) || !is<Range>(parts.live) || !parts.live.bounds.same(site.call)) {
            return false;
        }
        const receiver = code.body.taken(code.body.at(call.inputs, 0));
        if (!is<Id<Slot>>(receiver) || !parts.source.same(receiver) || !parts.order.same(descendingIndex)) {
            return false;
        }
        const failed = code.route(end.failure.route);
        if (failed.first !== null || !is<CallerError>(failed.to)) {
            return false;
        }
        seen = true;
    }
    return seen;
}

export function awaits(program: Program): string {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    let result = createText();
    for (let i: uint32 = 0; i < code.body.rows.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        if (is<Await>(code.body.row(id).operation)) {
            appendText(result, code.fails(id) ? "F" : "N");
        }
    }
    return finishText(result);
}

export function closesRequest(program: Program): boolean {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    if (code.frameRowCount() !== 1) {
        return false;
    }
    const frame = code.frameRow(new Id<Frame>(0));
    const task = frame.outstanding;
    const answer = code.answer(frame.close);
    if (task === null || !is<Possible>(answer)) {
        return false;
    }
    const first = code.route(answer.route).first;
    if (first === null) {
        return false;
    }
    const work = code.action(first).work;
    if (!is<RunEnd>(work)) {
        return false;
    }
    const release = code.release(work.step);
    const owner = wholeSlot(code.body.rows, release.place);
    return owner !== null && owner.same(task) && is<Always>(release.when) && !release.plain;
}

// The useful distinction at an invocation is whether the original place
// remains available through handoff or the argument requires a saved value.
function direct(input: Operand): boolean {
    return input.place !== null && input.save === null;
}

function inspectCall(body: SelectedBody, code: Verified, order: uint32): boolean {
    // Expression positions are preorder. The last call in evaluation
    // order is the outer call even when a later argument calls a helper.
    for (let i: uint32 = code.body.operationCount(); i > 0; i -= 1) {
        const id = new Id<OperationRow>(i - 1);
        const site = code.body.structure().link(id).point;
        const node = site.node;
        if (!is<ExpressionRef>(node) || !is<Call>(code.body.row(id).operation) || !code.reached(id)) {
            continue;
        }
        const row = body.expression(new ExpressionRef(body.owner, node.position));
        if (!is<InvocationExpression<Operand, Invocation>>(row.kind) || row.kind.invoke.phase !== site.phase) {
            continue;
        }
        const receiver: borrow<Operand | null> = row.kind.receiver;
        if (receiver !== null && order === 0) {
            return direct(receiver);
        }
        const index = receiver === null ? order : order - 1;
        if (index < rowCount(row.kind.inputs)) {
            return direct(rowAt(row.kind.inputs, index));
        }
    }
    return false;
}

export function readsOriginalArgument(assembly: mut<Assembly>, order: uint32): boolean {
    let choices = createList<Choice>();
    appendRow<Choice>(choices, new ById(new Id<Entry>(0)));
    const answer = select(assembly, choices);
    if (is<SelectionIssue>(answer)) {
        throw new Error(answer.reason);
    }
    const id = assembly.program.entry(0).instance;
    const code: borrow<Verified> = assembly.program.instance(id).code;
    return inspectCall(answer.body(id.position, new Host()), code, order);
}
