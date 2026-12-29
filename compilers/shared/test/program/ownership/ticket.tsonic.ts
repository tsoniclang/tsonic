import { BodyStamps, Point } from "../../../src/core/bodies/structure.js";
import { TicketTree, record } from "./ticket/tree.tsonic.js";
import { proofBody, proofOperation, proofRows } from "../../lowering/proof.tsonic.js";
import { EntryPoints, noDriver } from "../../../src/program/rows/driver.js";
import { Id } from "../../../src/base/identity/id.js";
import { resultOf, returnedTo } from "../../../src/core/bodies/inputs.js";
import { Body, BodyRows } from "../../../src/core/bodies/body.js";
import {
    Advance,
    Element,
    Produce,
    Scalar,
    Await,
    BreakExit,
    Choose,
    Finalizer,
    Leave,
    Loop,
    Protect,
    Scope,
} from "../../../src/core/operations/control.js";
import { type Operation, OperationRow } from "../../../src/core/operations/operation.js";
import { blockOccurrences, suspends } from "../../../src/core/bodies/walk.js";
import { below, through } from "../../../src/core/operations/compute.js";
import { Block } from "../../../src/core/storage/block.js";
import { InputSlot, localSlot, Slot, SlotName, temporarySlot } from "../../../src/core/storage/slot.js";
import {
    Action,
    always,
    type FlagChange,
    LivePlace,
    Release,
    RunEnd,
    ScopeExit,
    Frame,
    FrameDelivery,
    FrameDetails,
    frameError,
    frameValue,
    AfterLoop,
    Caller,
    CallerError,
    Closer,
    Closing,
    Completed,
    Context,
    type Destination,
    Empty,
    EnterBody,
    FailedEnd,
    Finalizer as EnterFinalizer,
    First,
    Impossible,
    LoopBody,
    LoopStep,
    Next,
    Paused,
    Possible,
    type RouteId,
    type WaitingId,
    ResumeWaiting,
    Route,
    Start,
    Suspend,
    Waiting,
} from "../../../src/core/bodies/release.js";
import { cleanupAction, data, saved, ticketDriver } from "./ticket/uses.tsonic.js";
import {
    Facts,
    OperationFacts,
    Outcome,
    type Prefix,
    releaseFailureOnly,
    Verified,
    writtenFailurePossible,
} from "../../../src/core/bodies/verified.js";
import {
    Breaking,
    ClosingBody,
    ExcludedArm,
    Normal,
    Raising,
    type Reason,
    ResolvedEffect,
    Returning,
    Void,
} from "../../../src/core/bodies/ways.js";
import { LoopMark, rootScope, ScopeMark } from "../../../src/core/storage/marks.js";
import { Place, type Step, type Taken } from "../../../src/core/storage/place.js";
import { Run, type BodyPool, type ProgramPool, type VerifiedPool } from "../../../src/core/storage/run.js";
import { ownedPassing, type TypeId, type TypeRow } from "../../../src/types/rows/type-rows.js";
import { IdList } from "../../../src/base/identity/list.js";
import { Table } from "../../../src/base/identity/table.js";
import { Application, constructorForm, Instance, ordinaryForm, taskForm } from "../../../src/core/bodies/function.js";
import {
    ClassForm,
    ClassLayout,
    PlatformClass,
    Cleanup,
    type Field,
    type CleanupPart,
    NoEnd,
    Storage,
} from "../../../src/core/storage/layout.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import { appendRow, createList } from "../../../src/platform/list.js";
import {
    Entry as PublicEntry,
    External,
    ExportedAlias,
    Overload,
    Module,
    Site,
} from "../../../src/program/rows/boundary.js";
import { Outline } from "../../../src/program/rows/outline.js";
import { Assembly, Program, ProgramRows } from "../../../src/program/rows/program.js";
import { Lines } from "../../../src/source/position.js";
import type { ModuleKey } from "../../../src/source/project.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import {
    kindBoolean,
    kindError,
    kindNominal,
    kindList,
    kindString,
    kindTask,
    kindVoid,
} from "../../../src/types/domains/domains.js";
import { validateProgram } from "../../../src/program/assembly/validation.js";
import { Types } from "../../../src/types/formation/formation.js";
import {
    Edge,
    type EdgeWay,
    wayClosed,
    wayCompleted,
    wayFailed,
    wayLeft,
    wayNo,
    wayYes,
} from "../../../src/core/bodies/edge.js";
import { Call } from "../../../src/core/operations/call.js";
import type { ExternalKey, InstanceKey } from "../../../src/core/storage/key.js";
import { CallSignature, Definition, Input } from "../../../src/core/storage/signature.js";
import type { Declaration } from "../../../src/names/declarations/declaration.js";
import {
    ExternalRules,
    Failures,
    InputRules,
    OperationRule,
    OperationPlatform,
    OperationSupport,
    type ParameterRule,
    type PlaceRule,
} from "../../../src/source/external.js";
import { categoryOwner } from "../../../src/source/facts.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../../src/platform/core.js";

function request(step: Advance, waits: boolean, restores: boolean): boolean {
    const output = resultOf(step);
    if (output === null || output.position !== 4 || suspends(step) !== waits) {
        return false;
    }
    const source = returnedTo(step);
    return source === null ? !restores : restores && source.position === 2;
}

export function traversalForms(): boolean {
    const source = new Id<Slot>(2);
    const item = new Id<Slot>(4);
    const end = new Block(8, 1);
    return (
        request(new Advance(source, new Element(item), end), false, false) &&
        request(new Advance(source, new Scalar(item), end), false, false) &&
        request(new Advance(source, new Produce(item, false), end), false, true) &&
        request(new Advance(source, new Produce(item, true), end), true, true)
    );
}

export function boundaryForms(): boolean {
    const top: uint32 = 0xffff_ffff;
    return (
        !below.permits(0, 0) &&
        through.permits(0, 0) &&
        below.permits(2, 3) &&
        through.permits(2, 3) &&
        !below.permits(4, 3) &&
        !through.permits(4, 3) &&
        !below.permits(top, top) &&
        through.permits(top, top)
    );
}

// A failed end diverts the return to the saved error. Its own start records the same route.
export function cleanupForms(): boolean {
    let facts = new Facts(releaseFailureOnly);
    const error = new Id<Slot>(3);
    const failed = facts.routes.add(new Route(new Raising(error), null, new CallerError(error)));
    const release = facts.releases.add(new Release(new Id<Place>(0), new Id<TypeRow>(0), always, false));
    const work = new RunEnd(release);
    const action = facts.actions.add(
        new Action(rootScope(), work, null, new Possible(failed), new Run<FlagChange, VerifiedPool>(0, 0)),
    );
    const result = new Void();
    const ordinary = facts.routes.add(new Route(new Returning(result), action, new Caller(result)));
    const start = facts.starts.add(new Start(new FailedEnd(action), null, null));
    facts.answers.append(new Possible(failed));
    const normal = facts.routes.at(ordinary);
    if (!is<Returning>(normal.reason) || !is<Caller>(normal.to)) {
        return false;
    }
    const first = normal.first;
    if (first === null) {
        return false;
    }
    const failure = facts.actions.at(first).failure;
    const answer = facts.answers.at(start);
    if (!is<Possible>(failure) || !is<Possible>(answer) || failure.route.position !== answer.route.position) {
        return false;
    }
    const route = facts.routes.at(failure.route);
    const to = route.to;
    const reason = route.reason;
    return (
        route.first === null &&
        is<Raising>(reason) &&
        is<CallerError>(to) &&
        reason.error.position === 3 &&
        to.error.position === 3
    );
}

export function tableForms(): boolean {
    let types = new Types();
    const text = types.primitive(kindString);
    let items = new IdList<TypeRow>();
    items.append(text);
    const list = types.library(kindList, items);
    let results = new IdList<TypeRow>();
    results.append(types.primitive(kindVoid));
    const task = types.library(kindTask, results);
    let rows = new ProgramRows();
    rows.addEvidence(list, false, false);
    rows.addEvidence(task, false, false);
    rows.addCleanup(new Cleanup(task, null, new Run<CleanupPart, ProgramPool>(0, 0)));
    const root = new Id<ModuleKey>(0);
    const language = new Id<ModuleKey>(1);
    rows.modules.append(new Module("demo", "main", "main.ts"));
    rows.modules.append(new Module("", "", ""));
    const origin = new Origin(new Id<Node>(0), roleWritten);
    rows.addLibraryRoot(root);
    const a = rows.aliases.add(new ExportedAlias(root, "Names", list, origin));
    const b = rows.aliases.add(new ExportedAlias(root, "Labels", list, origin));
    let sites = new Table<Node, Site>();
    sites.append(new Site(root, 9, 12));
    let lines = createList<Lines>();
    let display = new Lines();
    display.begin(6);
    appendRow(lines, move(display));
    appendRow(lines, new Lines());
    const program = new Program(move(types), move(rows), move(sites), move(lines), new EntryPoints(null, noDriver));
    if (program.rows.modules.at(root).language() || !program.rows.modules.at(language).language()) {
        return false;
    }
    if (program.rows.aliases.at(a).name !== "Names" || program.rows.aliases.at(b).name !== "Labels") {
        return false;
    }
    if (!program.rows.aliases.at(a).type.same(program.rows.aliases.at(b).type)) {
        return false;
    }
    const at = program.position(root, program.site(origin).start);
    if (at.line !== 1 || at.column !== 3 || !program.copies(text) || program.copies(list)) {
        return false;
    }
    const work = program.cleanup(task);
    return (
        is<NoEnd>(program.cleanup(text)) &&
        is<Storage>(program.cleanup(list)) &&
        is<Cleanup>(work) &&
        work.type.same(task) &&
        work.parts.count === 0
    );
}

export function constructorReceiver(): boolean {
    const form = constructorForm(new Id<Slot>(7));
    const self = form.receiver;
    return (
        self !== null &&
        self.position === 7 &&
        !form.yields &&
        !form.waits &&
        ordinaryForm.receiver === null &&
        taskForm.receiver === null &&
        !form.same(ordinaryForm)
    );
}

// The two empty lists have identical ranges but distinct destinations.
export function emptyEntries(): boolean {
    let rows = proofRows();
    rows.scopes.add(new ScopeMark());
    const mark = rows.loops.add(new LoopMark());
    const empty = new Block(0, 0);
    const origin = new Origin(new Id<Node>(0), roleWritten);
    let ops = new IdList<OperationRow>();
    ops.append(proofOperation(rows, new OperationRow(origin, new Loop(mark, empty, empty))));
    const root = rows.block(ops);
    const slots = new Run<Slot, BodyPool>(0, 0);
    const body = proofBody(move(rows), slots, slots, null, root);
    let facts = new Facts(releaseFailureOnly);
    facts.blocks = blockOccurrences(body);
    const checked = new Verified(move(body), move(facts));
    return (
        checked.body.rootScope.position === 0 &&
        checked.body.error === null &&
        checked.facts.blocks.count() === 3 &&
        checked.facts.blocks.at(new Id<Block>(1)).count === 0 &&
        checked.facts.blocks.at(new Id<Block>(2)).count === 0 &&
        checked.flags().count === 0 &&
        checked.effect().same(releaseFailureOnly) &&
        checked.facts.fails
    );
}

// Child order is written preorder, so the empty scope body comes before the empty loop step.
export function blockOrder(): boolean {
    let rows = proofRows();
    rows.scopes.add(new ScopeMark());
    const inner = rows.scopes.add(new ScopeMark());
    const mark = rows.loops.add(new LoopMark());
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const empty = new Block(0, 0);
    let ops = new IdList<OperationRow>();
    const scope = proofOperation(rows, new OperationRow(origin, new Scope(inner, empty)));
    ops.append(scope);
    const round = rows.block(ops);
    ops.clear();
    const loop = proofOperation(rows, new OperationRow(origin, new Loop(mark, round, empty)));
    ops.append(loop);
    const root = rows.block(ops);
    const slots = new Run<Slot, BodyPool>(0, 0);
    const body = proofBody(move(rows), slots, slots, null, root);
    const tree = new Outline(body);
    const blocks = blockOccurrences(body);
    return (
        tree.count() === 4 &&
        tree.count() === blocks.count() &&
        tree.inside(loop) === 1 &&
        tree.inside(scope) === 2 &&
        tree.scope(inner) === 2 &&
        tree.owner(3) === loop.position + 1 &&
        !tree.last(1) &&
        tree.last(2) &&
        tree.last(3) &&
        blocks.at(new Id<Block>(1)).count === 1 &&
        blocks.at(new Id<Block>(2)).count === 0 &&
        blocks.at(new Id<Block>(3)).count === 0
    );
}

// Part 0, one body from source to departures. All labels below are from the written trace.
function originAt(index: uint32): Origin {
    return new Origin(new Id<Node>(index), roleWritten);
}
function op(index: uint32): Id<OperationRow> {
    return new Id<OperationRow>(index);
}
function slot(index: uint32): Id<Slot> {
    return new Id<Slot>(index);
}
function scope(index: uint32): Id<ScopeMark> {
    return new Id<ScopeMark>(index);
}
function place(index: uint32): Id<Place> {
    return new Id<Place>(index);
}

export class TicketTypes implements ImplicitlyCopyable {
    readonly ticket: TypeId;
    readonly task: TypeId;
    readonly test: TypeId;
    readonly error: TypeId;
    readonly nothing: TypeId;

    constructor(types: mut<Types>) {
        this.nothing = types.primitive(kindVoid);
        this.test = types.primitive(kindBoolean);
        this.error = types.library(kindError, new IdList<TypeRow>());
        this.ticket = types.nominal(new Id<Declaration>(0), new IdList<TypeRow>(), kindNominal);
        let items = new IdList<TypeRow>();
        items.append(this.nothing);
        this.task = types.library(kindTask, items);
    }
}

function part(rows: mut<BodyRows>, first: uint32, second: uint32 | null): Block {
    let ids = new IdList<OperationRow>();
    ids.append(op(first));
    if (second !== null) {
        ids.append(op(second));
    }
    return rows.block(ids);
}
function statement(rows: mut<BodyRows>, operation: Operation, point: Point): void {
    const origin = originAt(rows.operations.count() + 6);
    record(rows, new OperationRow(origin, operation), point);
}
function invoke(id: uint32, result: Id<Slot> | null): Call {
    return new Call(result, new Id<ExternalKey>(id), new Run<Taken, BodyPool>(0, 0));
}
function statements(rows: mut<BodyRows>, t: TicketTypes, change: string): void {
    const predicate: uint32 = change === "callee" ? 1 : change === "target" ? 35 : 0;
    const effect: uint32 = change === "effect" ? 1 : 3;
    let tree = new TicketTree(rows.owner);
    const outer = tree.scope(null);
    const region = tree.scope(outer);
    tree.scope(region);
    const iteration = tree.scope(region);
    tree.scope(iteration);
    const cleanup = tree.scope(outer);
    const test = tree.call(originAt(10), new Id<ExternalKey>(predicate), t.test, true);
    const check = tree.call(originAt(14), new Id<ExternalKey>(1), t.nothing, false);
    const checked = tree.use(originAt(14), check, false);
    const task = tree.call(originAt(16), new Id<ExternalKey>(2), t.task, false);
    const wait = tree.wait(originAt(17), task, t.nothing);
    const awaited = tree.use(originAt(17), wait, false);
    const body = tree.sequence(originAt(13), iteration, checked, awaited);
    const cycle = tree.loop(originAt(8), test, body);
    const protectedBody = tree.sequence(originAt(7), region, cycle, null);
    const finish = tree.call(originAt(19), new Id<ExternalKey>(effect), t.nothing, false);
    const finished = tree.use(originAt(19), finish, false);
    const last = tree.sequence(originAt(18), cleanup, finished, null);
    const guardRegion = tree.protect(originAt(6), protectedBody, last);
    const root = tree.sequence(originAt(6), outer, guardRegion, null);
    const loop = rows.loops.add(new LoopMark());
    const empty = new Block(0, 0);
    const entered = part(rows, 1, null);
    const finalizer = new Finalizer(slot(2), part(rows, 12, null));
    statement(rows, new Protect(entered, null, finalizer), new Point(guardRegion, 0));
    const around = part(rows, 2, null);
    statement(rows, new Scope(scope(1), around), new Point(protectedBody, 1));
    const round = part(rows, 3, 7);
    statement(rows, new Loop(loop, round, empty), new Point(cycle, 0));
    const guard = part(rows, 4, 5);
    statement(rows, new Scope(scope(2), guard), new Point(cycle, 0));
    statement(rows, invoke(predicate, slot(3)), new Point(test, 1));
    const stop = part(rows, 6, null);
    statement(rows, new Choose(place(3), empty, stop), new Point(test, 3));
    statement(rows, new Leave(new BreakExit(loop)), new Point(cycle, 2));
    const inside = part(rows, 8, 9);
    statement(rows, new Scope(scope(3), inside), new Point(body, 1));
    statement(rows, invoke(1, null), new Point(check, 1));
    const request = part(rows, 10, 11);
    statement(rows, new Scope(scope(4), request), new Point(wait, 0));
    statement(rows, invoke(2, slot(4)), new Point(task, 1));
    statement(rows, new Await(null, slot(4)), new Point(wait, 2));
    const record = part(rows, 13, null);
    statement(rows, new Scope(scope(5), record), new Point(last, 1));
    statement(rows, invoke(effect, null), new Point(finish, 1));
    move(tree).seal(rows, root);
}

export function makeBody(stamps: mut<BodyStamps>, t: TicketTypes, change: string): Body {
    let rows = new BodyRows(stamps.next());
    for (let i: uint32 = 0; i < 6; i += 1) {
        rows.scopes.add(new ScopeMark());
    }
    const name = new SlotName("ticket", originAt(change === "origin" ? 900 : 0));
    rows.slots.add(
        new Slot(
            new InputSlot(change === "offset" ? 2 : change === "neighbor" ? 1 : 0),
            t.ticket,
            ownedPassing,
            name,
            scope(0),
        ),
    );
    rows.slots.add(new Slot(localSlot, t.error, ownedPassing, null, scope(0)));
    rows.slots.add(new Slot(change === "pending" ? temporarySlot : localSlot, t.error, ownedPassing, null, scope(0)));
    const guard = scope(change === "scope" ? 42 : change === "inactive" ? 5 : 2);
    rows.slots.add(new Slot(temporarySlot, change === "badguard" ? t.error : t.test, ownedPassing, null, guard));
    rows.slots.add(new Slot(change === "local" ? localSlot : temporarySlot, t.task, ownedPassing, null, scope(4)));
    for (let i: uint32 = 0; i < 5; i += 1) {
        const base = slot(i === 3 && change === "place" ? 1 : i);
        const type = i === 3 && change === "guard" ? t.error : rows.slots.at(slot(i)).type;
        rows.places.add(new Place(base, new Run<Step, BodyPool>(0, 0), type));
    }
    if (change === "unused") {
        rows.places.add(new Place(slot(63), new Run<Step, BodyPool>(0, 0), t.test));
    }
    statements(rows, t, change);
    const root = part(rows, 0, null);
    const input = rows.pool.single(slot(0));
    if (change === "neighbor") {
        rows.pool.single(slot(0));
    }
    let body = new Body(move(rows), input, change === "capture" ? input : new Run<Slot, BodyPool>(0, 0), null, root);
    body.error = slot(change === "error" ? 3 : 1);
    return move(body);
}

function imported(rows: mut<ProgramRows>, types: Types, index: uint32, name: string, result: TypeId): void {
    const source = new Definition(originAt(index + 2), new Id<ModuleKey>(0), name);
    const effects = new OperationRule(
        new Failures(index === 1, index === 2, false),
        true,
        false,
        new OperationSupport(false, null, null, null, false),
        new OperationPlatform(null, null, false, false),
    );
    const inputs = new InputRules(createList<ParameterRule>(), createList<PlaceRule>());
    const rules = new ExternalRules(name, true, effects, null, move(inputs));
    const signature = new CallSignature(
        new Run<Input, ProgramPool>(0, 0),
        false,
        result,
        ownedPassing,
        types.ownedBinding(),
    );
    const application = new Application(null, new Run<TypeRow, ProgramPool>(0, 0));
    rows.externals.append(new External(source, new Overload(null, 0, null), application, signature, move(rules)));
}

export function ticketRows(types: Types, t: TicketTypes, hook: Id<InstanceKey> | null): ProgramRows {
    return definitions(types, t, hook, t.ticket);
}
function definitions(types: Types, t: TicketTypes, hook: Id<InstanceKey> | null, owner: TypeId): ProgramRows {
    let rows = ticketImports(types, t);
    rows.addName(new Id<Declaration>(0), "Ticket", originAt(1));
    const form =
        hook === null
            ? new ClassForm(false, new PlatformClass(categoryOwner, null, null), false, "Ticket")
            : new ClassForm(false, null, false, null);
    if (owner.same(t.ticket)) {
        rows.addClass(new ClassLayout(originAt(1), owner, "Ticket", form, new Run<Field, ProgramPool>(0, 0)));
    }
    rows.addEvidence(owner, false, false);
    rows.addCleanup(new Cleanup(owner, hook, new Run<CleanupPart, ProgramPool>(0, 0)));
    return move(rows);
}

export function ticketImports(types: Types, t: TicketTypes): ProgramRows {
    let rows = new ProgramRows();
    rows.modules.append(new Module("ticket", "run", "run.ts"));
    rows.modules.append(new Module("", "", ""));
    rows.addEvidence(t.task, false, false);
    rows.addCleanup(new Cleanup(t.task, null, new Run<CleanupPart, ProgramPool>(0, 0)));
    imported(rows, types, 0, "more", t.test);
    imported(rows, types, 1, "check", t.nothing);
    imported(rows, types, 2, "tick", t.task);
    imported(rows, types, 3, "record", t.nothing);
    return move(rows);
}
function path(f: mut<Facts>, reason: Reason, first: Id<Action> | null, to: Destination, context: Context): RouteId {
    f.arrivals.append(context);
    return f.routes.add(new Route(reason, first, to));
}

function contextOf(f: Facts, w: WaitingId | null): Context {
    return new Context(w, w === null ? null : f.waiting.at(w).closing);
}

function startAt(f: mut<Facts>, start: Start, route: RouteId | null): Id<Start> {
    const id = f.starts.add(start);
    const site = start.site;
    if (is<FailedEnd>(site)) {
        f.answers.append(f.actions.at(site.action).failure);
    } else if (route === null) {
        f.answers.append(new Impossible(f.proofs.add(new ResolvedEffect())));
    } else {
        f.answers.append(new Possible(route));
    }
    f.replaced.append(null);
    return id;
}

function cross(f: mut<Facts>, ids: mut<IdList<ScopeExit>>, s: Id<Start>, sc: uint32, work: Id<Action> | null): void {
    ids.append(f.exits.add(new ScopeExit(scope(sc), s, work, null)));
}

// A nonempty interval at root runs D. The close interval in A alone runs X.
function leaving(f: mut<Facts>, s: Id<Start>, index: uint32, way: EdgeWay, w: WaitingId | null): void {
    let exits = new IdList<ScopeExit>();
    if (index === 5 || index === 6) {
        cross(f, exits, s, 2, null);
    }
    // On close X ends the frame's holding before leaving A. A has no owner left.
    if (index === 11) {
        cross(f, exits, s, 4, null);
    }
    const abrupt = way.same(wayFailed) || way.same(wayClosed);
    if (index === 9 || abrupt) {
        cross(f, exits, s, 3, null);
    }
    if (index === 2 || abrupt) {
        cross(f, exits, s, 1, null);
    }
    if (index === 13) {
        cross(f, exits, s, 5, null);
    }
    if (index === 0 || (index === 12 && w !== null && w.position !== 0)) {
        cross(f, exits, s, 0, new Id<Action>(1));
    }
    const run = f.pool.run(exits);
    f.spans.append(run);
}

function plain(f: mut<Facts>, index: uint32, way: EdgeWay, to: Destination): Id<Start> {
    const route = path(f, new Normal(), null, to, new Context(null, null));
    const s = startAt(f, new Start(new Edge(op(index), way), null, null), route);
    if (way.same(wayCompleted)) {
        leaving(f, s, index, way, null);
    } else {
        f.spans.append(new Run<ScopeExit, VerifiedPool>(0, 0));
    }
    return s;
}

function departure(f: mut<Facts>, index: uint32, way: EdgeWay, reason: Reason, w: WaitingId): Id<Start> {
    const first = way.same(wayClosed) ? new Id<Action>(0) : null;
    const context = contextOf(f, w);
    const route = path(f, reason, first, new EnterFinalizer(w), context);
    const s = startAt(f, new Start(new Edge(op(index), way), null, null), route);
    leaving(f, s, index, way, null);
    return s;
}

function excluded(f: mut<Facts>, index: uint32, w: WaitingId | null): void {
    const context = contextOf(f, w);
    startAt(f, new Start(new Edge(op(index), wayFailed), w, context.closing), null);
    f.spans.append(new Run<ScopeExit, VerifiedPool>(0, 0));
}

function finalEdges(f: mut<Facts>, index: uint32): void {
    for (let i: uint32 = 0; i < 3; i += 1) {
        const w = new Id<Waiting>(i);
        const context = contextOf(f, w);
        const start = new Start(new Edge(op(index), wayCompleted), w, context.closing);
        const to: Destination = index === 13 ? new Completed(op(12)) : new ResumeWaiting(w);
        const arrival = index === 13 ? context : new Context(null, context.closing);
        const route = path(f, new Normal(), null, to, arrival);
        const s = startAt(f, start, route);
        leaving(f, s, index, wayCompleted, w);
        if (index === 13) {
            excluded(f, 13, w);
        }
    }
}

function waits(f: mut<Facts>, live: Run<LivePlace, VerifiedPool>): void {
    const success = plain(f, 11, wayCompleted, new Completed(op(9)));
    const error = departure(f, 11, wayFailed, new Raising(slot(1)), new Id<Waiting>(1));
    const close = departure(f, 11, wayClosed, new ClosingBody(null), new Id<Waiting>(2));
    let deliveries = new IdList<FrameDelivery>();
    deliveries.append(f.deliveries.add(new FrameDelivery(frameValue, success)));
    deliveries.append(f.deliveries.add(new FrameDelivery(frameError, error)));
    const details = new FrameDetails(slot(4), null, f.pool.run(deliveries), close);
    const frame = f.frames.add(new Frame(op(11), live, null, details));
    const route = path(f, new Normal(), null, new Paused(op(11), frame), new Context(null, null));
    startAt(f, new Start(new Suspend(op(11)), null, null), route);
    f.spans.append(new Run<ScopeExit, VerifiedPool>(0, 0));
}

function edges(f: mut<Facts>, i: uint32, live: Run<LivePlace, VerifiedPool>): void {
    const loop = new Id<LoopMark>(0);
    if (i === 0) {
        const route = path(f, new Normal(), new Id<Action>(1), new Caller(new Void()), new Context(null, null));
        const s = startAt(f, new Start(new Edge(op(0), wayCompleted), null, null), route);
        leaving(f, s, i, wayCompleted, null);
    } else if (i === 1) {
        departure(f, 1, wayCompleted, new Normal(), new Id<Waiting>(0));
    } else if (i === 2) {
        plain(f, 2, wayCompleted, new Completed(op(1)));
    } else if (i === 3) {
        plain(f, 3, wayCompleted, new Next(op(7)));
    } else if (i === 4) {
        plain(f, 4, wayCompleted, new Next(op(5)));
        excluded(f, 4, null);
    } else if (i === 5) {
        plain(f, 5, wayYes, new First(new Id<Block>(5)));
        plain(f, 5, wayNo, new First(new Id<Block>(6)));
        plain(f, 5, wayCompleted, new Completed(op(3)));
    } else if (i === 6) {
        const route = path(f, new Breaking(loop), null, new AfterLoop(loop), new Context(null, null));
        const s = startAt(f, new Start(new Edge(op(6), wayLeft), null, null), route);
        leaving(f, s, i, wayLeft, null);
    } else if (i === 7) {
        plain(f, 7, wayCompleted, new LoopStep(loop));
    } else if (i === 8) {
        plain(f, 8, wayCompleted, new Next(op(9)));
        departure(f, 8, wayFailed, new Raising(slot(1)), new Id<Waiting>(1));
    } else if (i === 9) {
        plain(f, 9, wayCompleted, new Completed(op(7)));
    } else if (i === 10) {
        plain(f, 10, wayCompleted, new Next(op(11)));
        excluded(f, 10, null);
    } else if (i === 11) {
        waits(f, live);
    } else {
        finalEdges(f, i);
    }
}

function resumptions(f: mut<Facts>, d: Id<Action>): Run<Waiting, VerifiedPool> {
    const out = new Context(null, null);
    const caller = path(f, new Normal(), null, new Completed(op(0)), out);
    const error = path(f, new Raising(slot(2)), d, new CallerError(slot(2)), out);
    const closer = path(f, new ClosingBody(null), d, new Closer(null), out);
    const close = f.closings.add(new Closing(op(11), null));
    let ids = new IdList<Waiting>();
    ids.append(f.waiting.add(new Waiting(op(0), new Normal(), caller, null, null)));
    ids.append(f.waiting.add(new Waiting(op(0), new Raising(slot(2)), error, null, null)));
    ids.append(f.waiting.add(new Waiting(op(0), new ClosingBody(null), closer, null, close)));
    return f.pool.run(ids);
}

function boundaries(f: mut<Facts>, x: Id<Action>, d: Id<Action>): void {
    const out = new Context(null, null);
    const enter = path(f, new Normal(), null, new First(new Id<Block>(0)), out);
    const again = path(f, new Normal(), null, new LoopBody(new Id<LoopMark>(0)), out);
    const yes = path(f, new Normal(), null, new Completed(op(5)), out);
    const closing = f.waiting.at(new Id<Waiting>(2)).closing;
    let root = new IdList<Start>();
    root.append(startAt(f, new Start(new EnterBody(), null, null), enter));
    root.append(startAt(f, new Start(new FailedEnd(d), null, null), null));
    root.append(startAt(f, new Start(new FailedEnd(d), null, closing), null));
    const step = startAt(f, new Start(new Empty(new Id<Block>(9)), null, null), again);
    const choice = startAt(f, new Start(new Empty(new Id<Block>(5)), null, null), yes);
    const close = startAt(f, new Start(new FailedEnd(x), null, closing), null);
    while (f.spans.count() < f.starts.count()) {
        f.spans.append(new Run<ScopeExit, VerifiedPool>(0, 0));
    }
    f.boundaries.append(f.pool.run(root));
    f.boundaries.append(f.pool.single(step));
    f.boundaries.append(f.pool.single(choice));
    f.boundaries.append(new Run<Start, VerifiedPool>(0, 0));
    f.boundaries.append(f.pool.single(close));
    f.boundaries.append(new Run<Start, VerifiedPool>(0, 0));
}

function operationFacts(
    f: mut<Facts>,
    i: uint32,
    waiting: Run<Waiting, VerifiedPool>,
    live: Run<LivePlace, VerifiedPool>,
): void {
    const first = f.starts.count();
    edges(f, i, live);
    let ids = new IdList<Start>();
    for (let n = first; n < f.starts.count(); n += 1) {
        ids.append(new Id<Start>(n));
    }
    const starts = f.pool.run(ids);
    const uses = data(f, i);
    const observed = new Outcome(true, i === 8 || i === 11, i !== 6);
    const frames = i === 11 ? live : new Run<LivePlace, VerifiedPool>(0, 0);
    const saved = i === 0 ? waiting : new Run<Waiting, VerifiedPool>(0, 0);
    f.operations.append(new OperationFacts(observed, starts, frames, saved, uses));
    f.conversion.append(null);
    f.prefix.append(new Run<Prefix, VerifiedPool>(0, 0));
}

export function makeFacts(body: Body, t: TicketTypes, change: string): Facts {
    let f = new Facts(writtenFailurePossible);
    f.blocks = blockOccurrences(body);
    const x = cleanupAction(f, 4, t.task, "");
    const d = cleanupAction(f, 0, t.ticket, change);
    const waiting = resumptions(f, d);
    const live = saved(f, change);
    boundaries(f, x, d);
    for (let i: uint32 = 0; i < 14; i += 1) {
        operationFacts(f, i, waiting, live);
    }
    // The answer of more() is unknown. Neither arm can be excluded.
    if (change === "exclude yes" || change === "exclude no") {
        const starts = f.operations.at(op(5)).starts;
        const index: uint32 = change === "exclude yes" ? 0 : 1;
        const id = f.pool.at(starts, index);
        f.answers.exchange(id, new Impossible(f.proofs.add(new ExcludedArm())));
    }
    return move(f);
}

function sourceLine(i: uint32): uint32 {
    if (i < 14) {
        return i < 6 ? 0 : i < 8 ? 3 : 4;
    }
    if (i < 18) {
        return i === 14 ? 5 : 6;
    }
    return i === 18 ? 8 : 9;
}

// Mutate these independent, unpublished inputs before calling the same body validator.
export function ticketBody(): Body {
    let types = new Types();
    let stamps = new BodyStamps();
    return makeBody(stamps, new TicketTypes(types), "");
}
export function ticketFacts(): Facts {
    let types = new Types();
    const t = new TicketTypes(types);
    let stamps = new BodyStamps();
    return makeFacts(makeBody(stamps, t, ""), t, "");
}

// Unpublished. The publication check must run before handing this candidate to a consumer.
export function ticketCandidate(change: string): Program {
    let stamps = new BodyStamps();
    return candidate(stamps, change);
}

export function ticketCode(stamps: mut<BodyStamps>, t: TicketTypes): Verified {
    const body = makeBody(stamps, t, "");
    const facts = makeFacts(body, t, "");
    return new Verified(move(body), move(facts));
}

function candidate(stamps: mut<BodyStamps>, change: string): Program {
    let types = new Types();
    const t = new TicketTypes(types);
    let rows = definitions(types, t, null, t.ticket);
    const body = makeBody(stamps, t, change);
    const facts = makeFacts(body, t, change);
    offer(types, t, rows, new Verified(move(body), move(facts)), change);
    return ticketSites(stamps, move(types), move(rows));
}

export function addRun(types: Types, t: TicketTypes, rows: mut<ProgramRows>, code: owned<Verified>): void {
    offer(types, t, rows, move(code), "");
}
function offer(types: Types, t: TicketTypes, rows: mut<ProgramRows>, code: owned<Verified>, change: string): void {
    const module = new Id<ModuleKey>(0);
    const definition = new Definition(originAt(0), module, "run");
    const application = new Application(null, new Run<TypeRow, ProgramPool>(0, 0));
    const input = rows.inputs.add(new Input(change === "input" ? t.test : t.ticket, ownedPassing));
    const signature = new CallSignature(
        rows.pool.single(input),
        false,
        change === "result" ? t.test : t.task,
        ownedPassing,
        types.ownedBinding(),
    );
    if (change === "neighbor") {
        rows.pool.single(input);
    }
    rows.instances.append(
        new Instance(definition, application, change === "form" ? ordinaryForm : taskForm, signature, move(code)),
    );
    rows.addLibraryRoot(module);
    const root = new Id<ModuleKey>(change === "module" ? 70 : change === "hidden" ? 1 : 0);
    const site = originAt(change === "entrySite" ? 900 : 0);
    rows.entries.add(new PublicEntry(root, "run", new Id<InstanceKey>(change === "entry" ? 73 : 0), site));
}

export function ticketSites(stamps: mut<BodyStamps>, types: owned<Types>, rows: owned<ProgramRows>): Program {
    const module = new Id<ModuleKey>(0);
    let sites = new Table<Node, Site>();
    for (let i: uint32 = 0; i < 22; i += 1) {
        const at = sourceLine(i) * 64 + i;
        sites.append(new Site(module, at, at + 1));
    }
    let lines = createList<Lines>();
    let display = new Lines();
    for (let n: uint32 = 1; n < 10; n += 1) {
        display.begin(n * 64);
    }
    appendRow(lines, move(display));
    appendRow(lines, new Lines());
    const driver = ticketDriver(stamps, types, rows, originAt(1));
    return new Program(move(types), move(rows), move(sites), move(lines), new EntryPoints(null, driver));
}

export function ticketAssembly(): Assembly {
    let stamps = new BodyStamps();
    const program = ticketProject(stamps);
    return new Assembly(move(program), move(stamps));
}

export function ticketProgram(): Program {
    let stamps = new BodyStamps();
    return ticketProject(stamps);
}

export function ticketProject(stamps: mut<BodyStamps>): Program {
    const program = candidate(stamps, "");
    if (!validateProgram(program)) {
        throw new Error("Invalid Ticket program");
    }
    return move(program);
}

export function ticketTrace(): boolean {
    const program = ticketProgram();
    const code: borrow<Verified> = program.instance(new Id<InstanceKey>(0)).code;
    if (!code.fails(op(8)) || !code.fails(op(11)) || code.fails(op(10)) || code.completes(op(6))) {
        return false;
    }
    if (code.continuations(op(0)).count !== 3 || code.facts.blocks.count() !== 12) {
        return false;
    }
    const firstOp = code.body.operation(code.body.root, 0);
    if (!is<Protect>(code.body.row(firstOp).operation) || program.external(new Id<ExternalKey>(1)).name !== "check") {
        return false;
    }
    if (!code.body.slot(code.body.at(code.body.inputs, 0)).scope.same(rootScope())) {
        return false;
    }
    const pause = code.at(code.starts(op(11)), 3);
    const frame = code.frame(pause);
    const outstanding = frame.outstanding;
    if (outstanding === null || outstanding.position !== 4 || frame.deliveries.count !== 2) {
        return false;
    }
    const close = code.answer(frame.close);
    if (!is<Possible>(close) || code.exits(frame.close).count !== 3) {
        return false;
    }
    const first = code.route(close.route).first;
    if (first === null || first.position !== 0 || code.uses(first).count !== 1) {
        return false;
    }
    return code.facts.uses.count() === 6 && code.uses(op(11)).count === 1 && code.facts.actions.count() === 2;
}
