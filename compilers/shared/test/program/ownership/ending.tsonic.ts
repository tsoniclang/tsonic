import { BodyStamps, Point } from "../../../src/core/bodies/structure.js";
import { TicketTree, record } from "./ticket/tree.tsonic.js";
import { validateBody } from "../../../src/verify/checks/coverage.js";
import { appendText, createText, finishText } from "../../../src/platform/unicode.js";
import { Arena } from "../../../src/base/identity/arena.js";
import { zeros } from "../../../src/base/identity/uint32-vector.js";
import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { Body, BodyRows } from "../../../src/core/bodies/body.js";
import { Edge, type EdgeWay, wayClosed, wayCompleted, wayFailed } from "../../../src/core/bodies/edge.js";
import { Application, Instance, ordinaryForm } from "../../../src/core/bodies/function.js";
import {
    Action,
    type ActionId,
    always,
    type FlagChange,
    type LivePlace,
    Release,
    RunEnd,
    ScopeExit,
    type Support,
    type Answer,
    Caller,
    CallerError,
    Closer,
    Completed,
    Context,
    Finalizer,
    EnterBody,
    FailedEnd,
    First,
    Impossible,
    Possible,
    Route,
    Start,
    type StartId,
    type Waiting,
} from "../../../src/core/bodies/release.js";
import {
    Facts,
    None,
    OperationFacts,
    Outcome,
    type Prefix,
    releaseFailureOnly,
    type Subject,
    Use,
    type UseAction,
    UseDetails,
    useEnd,
    usePut,
    Verified,
} from "../../../src/core/bodies/verified.js";
import { ClosingBody, Normal, Raising, ResolvedEffect, Void } from "../../../src/core/bodies/ways.js";
import { blockOccurrences } from "../../../src/core/bodies/walk.js";
import { Call } from "../../../src/core/operations/call.js";
import { OperationRow } from "../../../src/core/operations/operation.js";
import type { Block } from "../../../src/core/storage/block.js";
import type { ExternalKey, InstanceKey } from "../../../src/core/storage/key.js";
import {
    ClassForm,
    ClassLayout,
    PlatformClass,
    Cleanup,
    type CleanupPart,
    Field,
    FieldDeclaration,
    FieldPart,
} from "../../../src/core/storage/layout.js";
import { rootScope, ScopeMark } from "../../../src/core/storage/marks.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import { Place, type Step, type Taken } from "../../../src/core/storage/place.js";
import { Run, type BodyPool, type ProgramPool, type VerifiedPool } from "../../../src/core/storage/run.js";
import { CallSignature, Definition, Input } from "../../../src/core/storage/signature.js";
import { InputSlot, localSlot, Slot, temporarySlot } from "../../../src/core/storage/slot.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../../src/platform/core.js";
import { createList } from "../../../src/platform/list.js";
import { validateProgram } from "../../../src/program/assembly/validation.js";
import { External, Overload } from "../../../src/program/rows/boundary.js";
import { Assembly, type Program, type ProgramRows } from "../../../src/program/rows/program.js";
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
import type { Declaration } from "../../../src/names/declarations/declaration.js";
import { categoryOwner } from "../../../src/source/facts.js";
import type { ModuleKey } from "../../../src/source/project.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { kindInt32, kindNominal, kindSequence } from "../../../src/types/domains/domains.js";
import { declaredStep } from "../../../src/types/domains/steps.js";
import { Types } from "../../../src/types/formation/formation.js";
import { mutablePassing, ownedPassing, type TypeId, type TypeRow } from "../../../src/types/rows/type-rows.js";
import { addRun, makeBody, makeFacts, ticketImports, ticketSites, TicketTypes } from "./ticket.tsonic.js";

// The hook calls endTicket(): Sequence<int32> synchronously. No error can
// escape that call. It is the release of the unstarted sequence that fails.
function site(index: uint32): Origin {
    return new Origin(new Id<Node>(index), roleWritten);
}
function slot(index: uint32): Id<Slot> {
    return new Id<Slot>(index);
}
function op(index: uint32): Id<OperationRow> {
    return new Id<OperationRow>(index);
}

function external(types: mut<Types>, rows: mut<ProgramRows>): TypeId {
    let args = new IdList<TypeRow>();
    args.append(types.primitive(kindInt32));
    const sequence = types.library(kindSequence, args);
    rows.addEvidence(sequence, false, false);
    rows.addCleanup(new Cleanup(sequence, null, new Run<CleanupPart, ProgramPool>(0, 0)));
    const effects = new OperationRule(
        new Failures(false, false, true),
        true,
        false,
        new OperationSupport(false, null, null, null, false),
        new OperationPlatform(null, null, false, false, true),
    );
    const inputs = new InputRules(createList<ParameterRule>(), createList<PlaceRule>());
    const rules = new ExternalRules("endTicket", true, effects, null, move(inputs));
    const signature = new CallSignature(
        new Run<Input, ProgramPool>(0, 0),
        false,
        sequence,
        ownedPassing,
        types.ownedBinding(),
    );
    const application = new Application(null, new Run<TypeRow, ProgramPool>(0, 0));
    const source = new Definition(site(18), new Id<ModuleKey>(0), "endTicket");
    rows.externals.append(
        new External(
            source,
            new Overload(null, 0, null, zeros(signature.inputs.count + 1)),
            application,
            signature,
            move(rules),
        ),
    );
    return sequence;
}

function use(
    f: mut<Facts>,
    at: Id<OperationRow> | ActionId,
    kind: UseAction,
    subject: Subject,
): Run<Use, VerifiedPool> {
    const details = new UseDetails(
        new None(),
        ownedPassing,
        new Run<Support, VerifiedPool>(0, 0),
        new Run<Start, VerifiedPool>(0, 0),
    );
    const id = f.uses.add(new Use(at, 0, kind, subject, details));
    return f.pool.single(id);
}

function path(f: mut<Facts>, route: Route): Possible {
    f.arrivals.append(new Context(null, null));
    return new Possible(f.routes.add(route));
}

function boundary(f: mut<Facts>, row: Start, answer: Answer, work: ActionId | null): StartId {
    const id = f.starts.add(row);
    f.answers.append(answer);
    f.replaced.append(null);
    // The failed end has consumed the last owner but still crosses the root.
    if (work === null && !is<FailedEnd>(row.site)) {
        f.spans.append(new Run<ScopeExit, VerifiedPool>(0, 0));
    } else {
        f.spans.append(f.pool.single(f.exits.add(new ScopeExit(rootScope(), id, work, null))));
    }
    return id;
}

function hookBody(stamps: mut<BodyStamps>, t: TicketTypes, sequence: TypeId): Body {
    let rows = new BodyRows(stamps.next());
    const root = rows.scopes.add(new ScopeMark());
    rows.slots.add(new Slot(new InputSlot(0), t.ticket, mutablePassing, null, root));
    rows.slots.add(new Slot(temporarySlot, sequence, ownedPassing, null, root));
    rows.slots.add(new Slot(localSlot, t.error, ownedPassing, null, root));
    rows.places.add(new Place(slot(1), new Run<Step, BodyPool>(0, 0), sequence));
    const invoke = new Call(slot(1), new Id<ExternalKey>(4), new Run<Taken, BodyPool>(0, 0));
    let block = new IdList<OperationRow>();
    let tree = new TicketTree(rows.owner);
    const scope = tree.scope(null);
    const call = tree.call(site(19), new Id<ExternalKey>(4), sequence, false);
    const drop = tree.use(site(19), call, false);
    const entry = tree.sequence(site(17), scope, drop, null);
    block.append(record(rows, new OperationRow(site(19), invoke), new Point(call, 1)));
    move(tree).seal(rows, entry);
    const operations = rows.block(block);
    const receiver = rows.pool.single(slot(0));
    let body = new Body(move(rows), receiver, new Run<Slot, BodyPool>(0, 0), null, operations);
    body.error = slot(2);
    return move(body);
}

// The slot in run holds a program class. Its hook can fail. Its only
// field is the external Ticket whose platform end must still run once.
function heldRows(types: mut<Types>, t: TicketTypes, damaged: boolean): ProgramRows {
    let rows = ticketImports(types, t);
    const declaration = new Id<Declaration>(1);
    const ticket = types.nominal(declaration, new IdList<TypeRow>(), kindNominal);
    rows.addName(new Id<Declaration>(0), "HeldTicket", site(1));
    rows.addName(declaration, "Ticket", site(20));
    const native = new ClassForm(false, new PlatformClass(categoryOwner, null, null), false, "Ticket");
    rows.addClass(new ClassLayout(site(20), ticket, "Ticket", native, new Run<Field, ProgramPool>(0, 0)));
    rows.addEvidence(ticket, false, false);
    rows.addCleanup(new Cleanup(ticket, null, new Run<CleanupPart, ProgramPool>(0, 0)));
    const field = rows.fields.add(
        new Field(
            new FieldDeclaration(site(21), ticket, false, false),
            declaredStep(new Id<Declaration>(2)),
            "ticket",
            ticket,
            ownedPassing,
        ),
    );
    const form = damaged
        ? new ClassForm(false, new PlatformClass(categoryOwner, null, null), false, "HeldTicket")
        : new ClassForm(false, null, false, null);
    const fields = rows.pool.single(field);
    rows.addClass(new ClassLayout(site(1), t.ticket, "HeldTicket", form, fields));
    rows.addEvidence(t.ticket, false, false);
    const part = rows.parts.add(new FieldPart(0, ticket));
    const parts = rows.pool.single(part);
    rows.addCleanup(new Cleanup(t.ticket, new Id<InstanceKey>(1), parts));
    return move(rows);
}

export function closeAnswer(damaged: boolean): boolean {
    let types = new Types();
    const t = new TicketTypes(types);
    let rows = heldRows(types, t, false);
    const sequence = external(types, rows);
    let stamps = new BodyStamps();
    return validateBody(hookCode(stamps, t, sequence, damaged), null);
}

function hookCode(stamps: mut<BodyStamps>, t: TicketTypes, sequence: TypeId, damaged: boolean): Verified {
    const body = hookBody(stamps, t, sequence);
    let f = new Facts(releaseFailureOnly);
    f.blocks = blockOccurrences(body);
    const enter = path(f, new Route(new Normal(), null, new First(new Id<Block>(0))));
    const fail = path(f, new Route(new Raising(slot(2)), null, new CallerError(slot(2))));
    const release = f.releases.add(new Release(new Id<Place>(0), always, false, false));
    const work = f.actions.add(
        new Action(rootScope(), new RunEnd(release), null, fail, new Run<FlagChange, VerifiedPool>(0, 0)),
    );
    const end = use(f, work, useEnd, new Id<Place>(0));
    f.actionUses.append(end);
    const normal = path(f, new Route(new Normal(), work, new Caller(new Void())));
    let exits = new IdList<Start>();
    exits.append(boundary(f, new Start(new EnterBody(), null, null), enter, null));
    if (!damaged) {
        exits.append(boundary(f, new Start(new FailedEnd(work), null, null), fail, null));
    }
    f.boundaries.append(f.pool.run(exits));
    let starts = new IdList<Start>();
    starts.append(boundary(f, new Start(new Edge(op(0), wayCompleted), null, null), normal, work));
    const no = new Impossible(f.proofs.add(new ResolvedEffect()));
    starts.append(boundary(f, new Start(new Edge(op(0), wayFailed), null, null), no, null));
    const put = use(f, op(0), usePut, slot(1));
    const outcome = new Outcome(true, false, true);
    f.operations.append(
        new OperationFacts(
            outcome,
            f.pool.run(starts),
            new Run<LivePlace, VerifiedPool>(0, 0),
            new Run<Waiting, VerifiedPool>(0, 0),
            put,
        ),
    );
    f.conversion.append(null);
    f.prefix.append(new Run<Prefix, VerifiedPool>(0, 0));
    return new Verified(move(body), move(f));
}

function hook(stamps: mut<BodyStamps>, types: Types, rows: mut<ProgramRows>, t: TicketTypes, sequence: TypeId): void {
    const receiver = rows.inputs.add(new Input(t.ticket, mutablePassing));
    const signature = new CallSignature(
        rows.pool.single(receiver),
        true,
        t.nothing,
        ownedPassing,
        types.ownedBinding(),
    );
    const application = new Application(t.ticket, new Run<TypeRow, ProgramPool>(0, 0));
    const source = new Definition(site(17), new Id<ModuleKey>(0), "drop");
    rows.instances.append(
        new Instance(source, application, ordinaryForm, signature, hookCode(stamps, t, sequence, false)),
    );
}

// D used to be shared. Its ordinary failure now transfers e to the caller,
// replacing any earlier error in p. Dclose must keep closing while it does so.
function splitEnd(f: mut<Facts>): ActionId {
    const d = f.actions.pop();
    const fail = path(f, new Route(new Raising(slot(1)), null, new CallerError(slot(1))));
    const duringClose = path(f, new Route(new ClosingBody(slot(1)), null, new Closer(slot(1))));
    const ordinary = f.actions.add(new Action(rootScope(), d.work, null, fail, d.changes));
    const close = f.actions.add(new Action(rootScope(), d.work, null, duringClose, d.changes));
    const end = use(f, close, useEnd, new Id<Place>(0));
    f.actionUses.append(end);
    const closing = f.waiting.at(new Id<Waiting>(2)).closing;
    const enter = f.pool.at(f.boundaries.at(rootScope()), 0);
    let starts = new IdList<Start>();
    starts.append(enter);
    starts.append(boundary(f, new Start(new FailedEnd(ordinary), null, null), fail, null));
    starts.append(boundary(f, new Start(new FailedEnd(close), null, closing), duringClose, null));
    f.boundaries.exchange(rootScope(), f.pool.run(starts));
    return close;
}

function failingFacts(body: Body, t: TicketTypes): Facts {
    let f = makeFacts(body, t, "");
    const close = splitEnd(f);
    let routes = new Arena<Route>();
    for (let i: uint32 = 0; i < f.routes.count(); i += 1) {
        const route: Route = f.routes.at(new Id<Route>(i));
        if (is<Closer>(route.to) && route.first !== null) {
            routes.add(new Route(route.reason, close, route.to));
        } else {
            routes.add(route);
        }
    }
    f.routes = move(routes);
    let exits = new Arena<ScopeExit>();
    for (let i: uint32 = 0; i < f.exits.count(); i += 1) {
        const exit: ScopeExit = f.exits.at(new Id<ScopeExit>(i));
        if (exit.first !== null && exit.scope.same(rootScope()) && f.starts.at(exit.start).closing !== null) {
            exits.add(new ScopeExit(rootScope(), exit.start, close, exit.after));
        } else {
            exits.add(exit);
        }
    }
    f.exits = move(exits);
    return move(f);
}

function candidate(stamps: mut<BodyStamps>, damaged: boolean): Program {
    let types = new Types();
    const t = new TicketTypes(types);
    let rows = heldRows(types, t, damaged);
    const sequence = external(types, rows);
    const body = makeBody(stamps, t, "");
    const facts = failingFacts(body, t);
    const code = new Verified(move(body), move(facts));
    addRun(types, t, rows, move(code));
    hook(stamps, types, rows, t, sequence);
    return ticketSites(stamps, move(types), move(rows));
}

export function acceptsExternalHook(): boolean {
    let stamps = new BodyStamps();
    return validateProgram(candidate(stamps, true));
}

export function failingTicketAssembly(): Assembly {
    let stamps = new BodyStamps();
    const program = failingTicketProject(stamps);
    return new Assembly(move(program), move(stamps));
}

export function failingTicketProgram(): Program {
    let stamps = new BodyStamps();
    return failingTicketProject(stamps);
}

export function failingTicketProject(stamps: mut<BodyStamps>): Program {
    const program = candidate(stamps, false);
    if (!validateProgram(program)) {
        throw new Error("Invalid failing Ticket program");
    }
    return move(program);
}

// Trace the published destinations and hook using only public readers.
function edge(code: Verified, index: uint32, way: EdgeWay): Route {
    const starts = code.starts(op(index));
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const id = code.at(starts, i);
        const site = code.start(id).site;
        if (is<Edge>(site) && site.way.same(way)) {
            const answer = code.answer(id);
            if (is<Possible>(answer)) {
                return code.route(answer.route);
            }
        }
    }
    throw new Error("Expected an executable edge");
}

function called(program: Program, code: Verified, index: uint32): string {
    const call = code.body.row(op(index)).operation;
    if (!is<Call>(call)) {
        throw new Error("Expected a call");
    }
    const target = call.target;
    if (!is<Id<ExternalKey>>(target)) {
        throw new Error("Expected an imported function");
    }
    return program.external(target).name;
}

function ended(code: Verified, id: ActionId): Route {
    const action = code.action(id);
    if (!is<RunEnd>(action.work) || action.then !== null) {
        throw new Error("Expected one final end");
    }
    const failure = action.failure;
    if (!is<Possible>(failure)) {
        throw new Error("Expected a possible end error");
    }
    const route = code.route(failure.route);
    if (route.first !== null) {
        throw new Error("The end was already consumed");
    }
    return route;
}

function hookTrace(program: Program, code: Verified, id: ActionId): string {
    const work = code.action(id).work;
    if (!is<RunEnd>(work)) {
        throw new Error("Missing Ticket end");
    }
    const cleanup = program.cleanup(code.body.place(code.release(work.step).place).type);
    if (!is<Cleanup>(cleanup)) {
        throw new Error("Missing cleanup");
    }
    const target = cleanup.hook;
    if (target === null) {
        throw new Error("Missing Ticket hook");
    }
    const drop: borrow<Verified> = program.instance(target).code;
    const first = edge(drop, 0, wayCompleted).first;
    if (first === null || !is<CallerError>(ended(drop, first).to)) {
        throw new Error("Missing sequence release failure");
    }
    if (!drop.effect().same(releaseFailureOnly)) {
        throw new Error("Unexpected written failure of drop");
    }
    let output = createText();
    appendText(output, called(program, drop, 0));
    appendText(output, " closeSequence");
    if (cleanup.parts.count !== 1) {
        throw new Error("Expected one native field");
    }
    const part = program.part(program.at(cleanup.parts, 0));
    if (!is<FieldPart>(part) || part.position !== 0) {
        throw new Error("Expected the Ticket field");
    }
    const layout: borrow<ClassLayout | null> = program.classLayout(part.type);
    if (layout === null) {
        throw new Error("Expected the native layout");
    }
    const name = layout.form.external;
    if (name === null || name !== "Ticket") {
        throw new Error("Expected the native Ticket");
    }
    const end = program.cleanup(part.type);
    if (!is<Cleanup>(end)) {
        throw new Error("Expected a native end");
    }
    if (end.hook !== null || end.parts.count !== 0) {
        throw new Error("Expected the platform end alone");
    }
    appendText(output, " end");
    return finishText(output);
}

function resultOfEnd(code: Verified, action: ActionId): string {
    const error = ended(code, action).to;
    if (is<Closer>(error)) {
        const given = error.error;
        if (given === null || !given.same(slot(1))) {
            throw new Error("Lost close error");
        }
        return " closer-end-error";
    }
    if (!is<CallerError>(error) || !error.error.same(slot(1))) {
        throw new Error("Lost end error");
    }
    return " caller-end-error";
}

export function endingTrace(scenario: string): string {
    const program = failingTicketProgram();
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    let trace = createText();
    let route = edge(code, 1, wayCompleted);
    if (scenario === "check") {
        route = edge(code, 8, wayFailed);
        appendText(trace, called(program, code, 8));
        appendText(trace, "-error ");
    } else if (scenario === "close") {
        route = edge(code, 11, wayClosed);
        const first = route.first;
        if (first === null || !is<RunEnd>(code.action(first).work)) {
            throw new Error("Unclosed task");
        }
        appendText(trace, "closeTask ");
    }
    const to = route.to;
    if (!is<Finalizer>(to)) {
        throw new Error("Missing finalizer");
    }
    appendText(trace, called(program, code, 13));
    appendText(trace, " ");
    const waiting = code.waiting(to.waiting);
    let resumed: Route = code.route(waiting.resume);
    if (is<Completed>(resumed.to)) {
        resumed = edge(code, 0, wayCompleted);
    }
    const action = resumed.first;
    if (action === null) {
        throw new Error("Missing Ticket release");
    }
    appendText(trace, hookTrace(program, code, action));
    if (scenario !== "success") {
        appendText(trace, resultOfEnd(code, action));
    } else {
        if (!is<Caller>(resumed.to)) {
            throw new Error("Expected normal return");
        }
        appendText(trace, " return");
    }
    return finishText(trace);
}
