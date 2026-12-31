import { proofRows, proofOperation, proofBody } from "../../lowering/proof.tsonic.js";
import { ordinaryForm } from "../../../src/core/bodies/function.js";
import { Id } from "../../../src/base/identity/id.js";
import { ReplayDuties } from "../../../src/verify/checks/occupancy.js";
import { IdList } from "../../../src/base/identity/list.js";
import { Edge, wayLeft } from "../../../src/core/bodies/edge.js";
import {
    Action,
    type Always,
    always,
    ByFlag,
    type IfReady,
    LivePath,
    LivePlace,
    Flag,
    FlagChange,
    ifReady,
    Install,
    Release,
    RunEnd,
    ScopeExit,
    Frame,
    type FrameDelivery,
    FrameDetails,
    Support,
    SupportDetails,
    AfterLoop,
    type Answer,
    Closer,
    Closing,
    Finalizer,
    Handler,
    LoopBody,
    Caller,
    CallerError,
    Completed,
    Context,
    LoopStep,
    ResumeWaiting,
    Waiting,
    Empty,
    EnterBody,
    First,
    Impossible,
    Possible,
    Route,
    type Site,
    Start,
    type StartId,
} from "../../../src/core/bodies/release.js";
import {
    Facts,
    OperationFacts,
    None,
    Outcome,
    Use,
    UseDetails,
    useRead,
    useTake,
    usePut,
    useEnd,
    neverFails,
    releaseFailureOnly,
    Verified,
} from "../../../src/core/bodies/verified.js";
import {
    Breaking,
    ClosingBody,
    Continuing,
    Normal,
    NoSuchOutcome,
    type Proof,
    Raising,
    Unreachable,
    Void,
} from "../../../src/core/bodies/ways.js";
import { Borrow, Write } from "../../../src/core/operations/transfer.js";
import { Blocks, validEvidence } from "../../../src/verify/checks/evidence.js";
import { validContext, validFailure, validInstall, validPair } from "../../../src/verify/checks/departures.js";
import { blockOccurrences, BlockWalk } from "../../../src/core/bodies/walk.js";
import { BodyRows } from "../../../src/core/bodies/body.js";
import { Join } from "../../../src/core/operations/build.js";
import { NamedElement, OtherElements, UnpackList } from "../../../src/core/operations/parts.js";
import { Split } from "../../../src/core/operations/split.js";
import {
    BreakExit,
    Choose,
    ContinueExit,
    Finalizer as Finally,
    Handler as Catch,
    Leave,
    Loop,
    Protect,
    ReturnExit,
    Scope,
    ThrowExit,
} from "../../../src/core/operations/control.js";
import { type Operation, type OperationId, OperationRow } from "../../../src/core/operations/operation.js";
import {
    AggregateConstant,
    ChangedElement,
    type Constant,
    FilledConstant,
    TextConstant,
} from "../../../src/core/storage/constant.js";
import { CallSignature, Input } from "../../../src/core/storage/signature.js";
import { Block } from "../../../src/core/storage/block.js";
import { LoopMark, ScopeMark, rootScope } from "../../../src/core/storage/marks.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import {
    FieldStep,
    ArmStep,
    TargetStep,
    ElementStep,
    Place,
    type Step,
    type Taken,
} from "../../../src/core/storage/place.js";
import { Run, type BodyPool, type ProgramPool, type VerifiedPool } from "../../../src/core/storage/run.js";
import { Slot, localSlot, temporarySlot } from "../../../src/core/storage/slot.js";
import { is, move, type mut, type uint32 } from "../../../src/platform/core.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { ProgramRows } from "../../../src/program/rows/program.js";
import { matchesRequirement, validateProgram, validValueGraph } from "../../../src/program/assembly/validation.js";
import type { ResultBinding } from "../../../src/types/rows/origins.js";
import { mutablePassing, ownedPassing, readPassing, type TypeRow } from "../../../src/types/rows/type-rows.js";
import { validateBody, validOperands, validTree } from "../../../src/verify/checks/coverage.js";

import { twistIntervals } from "./ticket/uses.tsonic.js";
import { ticketBody, ticketCandidate, ticketFacts } from "./ticket.tsonic.js";

function add(rows: mut<BodyRows>, op: Operation): OperationId {
    return proofOperation(rows, new OperationRow(new Origin(new Id<Node>(0), roleWritten), op));
}

function one(rows: mut<BodyRows>, id: OperationId): Block {
    let ids = new IdList<OperationRow>();
    ids.append(id);
    return rows.block(ids);
}

export function loopTree(change: string): boolean {
    let rows = proofRows();
    rows.scopes.add(new ScopeMark());
    const empty = new Block(0, 0);
    if (change === "overrun") {
        return validTree(rows, new Block(0xffff_ffff, 2));
    }
    if (change === "empty") {
        return validTree(rows, empty);
    }
    const mark = rows.loops.add(new LoopMark());
    const outer = change === "wrong mark" ? new Id<LoopMark>(1) : mark;
    const jump = change === "continue" ? new Leave(new ContinueExit(mark)) : new Leave(new BreakExit(mark));
    const child = add(rows, jump);
    let body = one(rows, child);
    if (change === "nested" || change === "same mark") {
        const inner = change === "nested" ? rows.loops.add(new LoopMark()) : mark;
        const nested = add(rows, new Loop(inner, body, empty));
        body = one(rows, nested);
    }
    if (change === "cycle") {
        body = one(rows, new Id<OperationRow>(1));
    }
    if (change === "foreign child") {
        body = one(rows, new Id<OperationRow>(44));
    }
    if (change === "orphan") {
        body = empty;
    }
    const loop = add(rows, new Loop(outer, body, change === "duplicate" ? body : empty));
    let root = new IdList<OperationRow>();
    root.append(loop);
    if (change === "inactive break") {
        root.append(add(rows, new Leave(new BreakExit(mark))));
    } else if (change === "inactive continue") {
        root.append(add(rows, new Leave(new ContinueExit(mark))));
    } else if (change === "root reused") {
        root.append(add(rows, new Scope(rootScope(), empty)));
    } else if (change === "foreign scope") {
        root.append(add(rows, new Scope(new Id<ScopeMark>(1), empty)));
    } else {
        root.append(add(rows, new Leave(new ReturnExit(null))));
    }
    const block = rows.block(root);
    return validTree(rows, block);
}

// Values can point forwards, backwards and twice to the same component.
// The graph test is independent of the type layout check.
export function constantGraph(change: string): boolean {
    let rows = new ProgramRows();
    const type = new Id<TypeRow>(0);
    const first = new Id<Constant>(0);
    const second = new Id<Constant>(1);
    if (change === "component run") {
        rows.constants.add(new AggregateConstant(type, new Run<Constant, ProgramPool>(0xffff_ffff, 2)));
    } else if (change === "change run") {
        rows.constants.add(new FilledConstant(type, new Run<ChangedElement, ProgramPool>(0xffff_ffff, 2)));
    } else if (change === "self" || change === "cycle" || change === "forward") {
        const edge = rows.pool.single(change === "self" ? first : second);
        rows.constants.add(new AggregateConstant(type, edge));
        if (change === "cycle") {
            rows.constants.add(new AggregateConstant(type, rows.pool.single(first)));
        } else {
            rows.constants.add(new TextConstant(type, "leaf"));
        }
    } else {
        rows.constants.add(new TextConstant(type, "leaf"));
        if (change === "dag" || change === "deep" || change === "bad child") {
            let children = new IdList<Constant>();
            children.append(first);
            children.append(change === "bad child" ? new Id<Constant>(2) : first);
            let prior = rows.constants.add(new AggregateConstant(type, rows.pool.run(children)));
            if (change === "deep") {
                for (let i = 0; i < 10000; i += 1) {
                    prior = rows.constants.add(new AggregateConstant(type, rows.pool.single(prior)));
                }
            }
        } else {
            let changes = new IdList<ChangedElement>();
            changes.append(rows.changes.add(new ChangedElement(2, first)));
            const position: uint32 = change === "descending" ? 1 : change === "repeated position" ? 2 : 3;
            const other = rows.changes.add(new ChangedElement(position, change === "element cycle" ? second : first));
            changes.append(change === "bad change" ? new Id<ChangedElement>(2) : other);
            rows.constants.add(new FilledConstant(type, rows.pool.run(changes)));
        }
    }
    return validValueGraph(rows);
}

export function method(change: string): boolean {
    let rows = new ProgramRows();
    const seen = new Id<TypeRow>(0);
    const concrete = new Id<TypeRow>(1);
    const type = new Id<TypeRow>(2);
    const origins = new Id<ResultBinding>(0);
    let wanted = new IdList<Input>();
    wanted.append(rows.inputs.add(new Input(seen, readPassing)));
    wanted.append(rows.inputs.add(new Input(type, ownedPassing)));
    const signature = new CallSignature(rows.pool.run(wanted), true, type, ownedPassing, origins);
    let actual = new IdList<Input>();
    actual.append(rows.inputs.add(new Input(change === "wrong owner" ? seen : concrete, readPassing)));
    if (change !== "arity") {
        actual.append(
            rows.inputs.add(
                new Input(change === "input" ? seen : type, change === "mode" ? readPassing : ownedPassing),
            ),
        );
    }
    const run = change === "input run" ? new Run<Input, ProgramPool>(0xffff_ffff, 2) : rows.pool.run(actual);
    const implementation = new CallSignature(
        run,
        change !== "receiver",
        change === "result" ? seen : type,
        change === "access" ? readPassing : ownedPassing,
        change === "origins" ? new Id<ResultBinding>(1) : origins,
    );
    return matchesRequirement(rows, seen, concrete, signature, implementation);
}

function listParts(rows: mut<BodyRows>, change: string): UnpackList {
    const first = new Id<Slot>(1);
    const second = new Id<Slot>(2);
    let names = new IdList<NamedElement>();
    names.append(rows.elements.add(new NamedElement(1, first)));
    const position: uint32 = change === "reversed" ? 0 : change === "outside" ? 3 : 2;
    const other = rows.elements.add(new NamedElement(position, change === "aliased output" ? first : second));
    names.append(change === "missing element" ? new Id<NamedElement>(2) : other);
    const rest = new OtherElements(null, change === "tail alias" ? second : null);
    return new UnpackList(new Id<Slot>(0), null, 3, rows.pool.run(names), rest);
}

function addJoin(rows: mut<BodyRows>, change: string): void {
    let parts = new IdList<Taken>();
    const constant = new Id<Constant>(0);
    const slot = new Id<Slot>(0);
    parts.append(rows.taken.add(change === "constants" ? constant : slot));
    let other: Taken = new Id<Slot>(1);
    if (change === "constants") {
        other = constant;
    }
    if (change === "duplicate") {
        other = slot;
    }
    if (change === "local") {
        other = new Id<Slot>(3);
    }
    if (change === "unknown slot") {
        other = new Id<Slot>(4);
    }
    if (change === "unknown constant") {
        other = new Id<Constant>(1);
    }
    parts.append(change === "unknown taken" ? new Id<Taken>(2) : rows.taken.add(other));
    const run = change === "bad run" ? new Run<Taken, BodyPool>(0xffff_ffff, 2) : rows.pool.run(parts);
    add(rows, new Join(new Id<Slot>(change === "missing result" ? 4 : 2), run));
}

export function operands(change: string): boolean {
    let rows = proofRows();
    const scope = rows.scopes.add(new ScopeMark());
    const type = new Id<TypeRow>(0);
    const source = rows.slots.add(new Slot(temporarySlot, type, ownedPassing, null, scope));
    const first = rows.slots.add(new Slot(temporarySlot, type, ownedPassing, null, scope));
    const second = rows.slots.add(new Slot(temporarySlot, type, ownedPassing, null, scope));
    const local = rows.slots.add(new Slot(localSlot, type, ownedPassing, null, scope));
    const key = new Id<Constant>(0);
    if (change === "split" || change === "aliased split" || change === "local split") {
        add(
            rows,
            new Split(
                first,
                change === "aliased split" ? first : change === "local split" ? local : second,
                source,
                key,
                true,
            ),
        );
    } else if (
        change === "list" ||
        change === "reversed" ||
        change === "outside" ||
        change === "aliased output" ||
        change === "missing element" ||
        change === "tail alias"
    ) {
        const parts = listParts(rows, change);
        add(rows, parts);
    } else {
        addJoin(rows, change);
    }
    return validOperands(rows);
}

function boundary(facts: mut<Facts>, site: Site, answer: Answer, change: string): StartId {
    const id = facts.starts.add(new Start(site, null, null));
    if (change !== "missing answer") {
        facts.answers.append(answer);
    }
    if (change !== "missing spans") {
        facts.spans.append(new Run<ScopeExit, VerifiedPool>(0, 0));
    }
    if (change !== "missing replaced") {
        facts.replaced.append(null);
    }
    return id;
}

// With no operations there are two transfers. The root is entered and then
// its empty occurrence returns void. They have different destinations.
export function emptyBody(change: string): boolean {
    let rows = proofRows();
    rows.scopes.add(new ScopeMark());
    const root = new Block(0, 0);
    const body = proofBody(move(rows), new Run<Slot, BodyPool>(0, 0), new Run<Slot, BodyPool>(0, 0), null, root);
    let facts = new Facts(neverFails);
    const block = facts.blocks.add(root);
    const enter = facts.routes.add(new Route(new Normal(), null, new First(block)));
    const end = facts.routes.add(new Route(new Normal(), null, new Caller(new Void())));
    facts.arrivals.append(new Context(null, null));
    if (change !== "no arrival") {
        facts.arrivals.append(new Context(null, null));
    }
    let ids = new IdList<Start>();
    if (change !== "no entry") {
        ids.append(boundary(facts, new EnterBody(), new Possible(enter), "valid"));
    }
    let answer: Answer = new Possible(end);
    if (change === "invented proof") {
        answer = new Impossible(facts.proofs.add(new Unreachable()));
    }
    if (change === "absent proof") {
        answer = new Impossible(new Id<Proof>(0));
    }
    if (change === "foreign route") {
        answer = new Possible(new Id<Route>(2));
    }
    if (change === "cycle") {
        answer = new Possible(enter);
    }
    const empty = new Empty(change === "foreign block" ? new Id<Block>(1) : block);
    if (change !== "no empty") {
        const id = boundary(facts, empty, answer, change);
        if (change !== "missing spans" && change !== "no root interval") {
            const exit = facts.exits.add(new ScopeExit(rootScope(), id, null, null));
            facts.spans.exchange(id, facts.pool.single(exit));
        }
        if (change !== "omitted boundary") {
            ids.append(id);
        }
        if (change === "duplicate") {
            ids.append(boundary(facts, empty, answer, "valid"));
        }
    }
    if (change === "duplicate answer") {
        facts.answers.append(answer);
    }
    if (change === "bad boundary") {
        ids.append(new Id<Start>(17));
    }
    const list = facts.pool.run(ids);
    if (change === "other scope") {
        facts.boundaries.append(new Run<Start, VerifiedPool>(0, 0));
    }
    facts.boundaries.append(list);
    const checked = new Verified(move(body), move(facts));
    return validateBody(checked, null);
}

// One occupied store. The successful and failing disposal both retain
// exactly the same pending installation. The failed route propagates error.
export function replacePlan(change: string): boolean {
    let rows = proofRows();
    const scope = rows.scopes.add(new ScopeMark());
    const type = new Id<TypeRow>(0);
    const value = rows.slots.add(new Slot(temporarySlot, type, ownedPassing, null, scope));
    const old = rows.slots.add(new Slot(localSlot, type, ownedPassing, null, scope));
    const a = rows.steps.add(new FieldStep(0, type));
    const b = rows.steps.add(new FieldStep(change === "different field" ? 1 : 0, type));
    const path = rows.pool.single(a);
    const target = rows.pool.single(b);
    const part = change === "different field" || change === "same field" || change === "wrong type";
    const place = rows.places.add(new Place(old, part ? path : new Run<Step, BodyPool>(0, 0), type));
    const ended = part ? rows.places.add(new Place(old, target, type)) : place;
    const write = add(rows, new Write(place, value, null));
    const root = one(rows, write);
    const body = proofBody(move(rows), new Run<Slot, BodyPool>(0, 0), new Run<Slot, BodyPool>(0, 0), null, root);
    let facts = new Facts(releaseFailureOnly);
    const no = new Impossible(facts.proofs.add(new NoSuchOutcome()));
    const changes = new Run<FlagChange, VerifiedPool>(0, 0);
    const work = new Install(
        change === "wrong write" ? new Id<OperationRow>(1) : write,
        change === "wrong slot" ? old : value,
        change === "foreign place" ? new Id<Place>(1) : place,
    );
    const next = change === "install twice" ? facts.actions.add(new Action(scope, work, null, no, changes)) : null;
    const install = facts.actions.add(
        new Action(scope, work, next, change === "install fails" ? new Possible(new Id<Route>(0)) : no, changes),
    );
    const bad = change === "repeated end" ? new Id<Action>(1) : change === "failure loses value" ? null : install;
    let failed = bad;
    if (change === "outer failure" || change === "reinstall on outer failure") {
        const extra = change === "outer failure" ? null : install;
        const later = facts.routes.add(new Route(new Raising(old), extra, new CallerError(old)));
        const cleanup = facts.releases.add(new Release(place, type, always, false, false));
        const end = facts.actions.add(new Action(scope, new RunEnd(cleanup), null, new Possible(later), changes));
        failed = facts.actions.add(new Action(scope, work, end, no, changes));
    }
    const fail = facts.routes.add(new Route(new Raising(old), failed, new CallerError(old)));
    let guard: Always | IfReady | ByFlag = always;
    if (change === "if ready") {
        guard = ifReady;
    }
    if (change === "wrong flag") {
        guard = new ByFlag(new Id<Flag>(0));
    }
    const release = facts.releases.add(
        new Release(ended, change === "wrong type" ? new Id<TypeRow>(1) : type, guard, false, false),
    );
    const first = facts.actions.add(
        new Action(
            scope,
            new RunEnd(release),
            change === "missing install" ? null : install,
            new Possible(fail),
            changes,
        ),
    );
    const route = new Route(
        new Normal(),
        change === "first store" ? install : first,
        change === "aliased success" ? new Caller(new Void()) : new Completed(write),
    );
    const checked = new Verified(move(body), move(facts));
    return validInstall(checked, write, route);
}

// The two empty loop children have identical slices. In the conditional,
// the nested empty then body precedes the nonempty else block.
export function occurrences(kind: string): boolean {
    let rows = proofRows();
    rows.scopes.add(new ScopeMark());
    const empty = new Block(0, 0);
    let root = empty;
    if (kind === "guard") {
        const guard = add(
            rows,
            new Protect(empty, new Catch(new Id<Slot>(0), empty), new Finally(new Id<Slot>(1), empty)),
        );
        root = one(rows, guard);
    } else if (kind === "loop") {
        const mark = rows.loops.add(new LoopMark());
        const loop = add(rows, new Loop(mark, empty, empty));
        root = one(rows, loop);
    } else {
        const yes = rows.scopes.add(new ScopeMark());
        const no = rows.scopes.add(new ScopeMark());
        const a = add(rows, new Scope(yes, empty));
        const b = add(rows, new Scope(no, empty));
        const left = one(rows, a);
        const right = one(rows, b);
        const branch = add(rows, new Choose(new Id<Constant>(0), left, right));
        root = one(rows, branch);
    }
    const body = proofBody(move(rows), new Run<Slot, BodyPool>(0, 0), new Run<Slot, BodyPool>(0, 0), null, root);
    if (!validTree(body.rows, body.root)) {
        return false;
    }
    if (kind === "guard") {
        let walk = new BlockWalk(body);
        if (walk.next(body).ordinal !== 0 || walk.next(body).ordinal !== 0) {
            return false;
        }
        return walk.next(body).ordinal === 1 && walk.next(body).ordinal === 2 && !walk.more();
    }
    const blocks = blockOccurrences(body);
    if (blocks.at(new Id<Block>(0)).count !== 1 || blocks.at(new Id<Block>(2)).count !== 0) {
        return false;
    }
    if (kind === "loop") {
        return blocks.count() === 3 && blocks.at(new Id<Block>(1)).count === 0;
    }
    return (
        blocks.count() === 5 &&
        blocks.at(new Id<Block>(1)).first === 0 &&
        blocks.at(new Id<Block>(3)).first === 1 &&
        blocks.at(new Id<Block>(4)).count === 0
    );
}

export function ticketValid(change: string): boolean {
    return validateProgram(ticketCandidate(change));
}

function twistFrame(facts: mut<Facts>, change: string): void {
    const frame = facts.frames.pop();
    const task = new Id<Slot>(4);
    const slot = new Id<Slot>(0);
    const point = change === "wrong point" ? new Id<OperationRow>(10) : frame.point;
    const outstanding = change === "wrong owner" ? slot : frame.outstanding;
    const ready = change === "ready and outstanding" ? task : frame.ready;
    const first = facts.pool.at(frame.deliveries, 0);
    const close = change === "lost close" ? facts.deliveries.at(first).start : frame.close;
    let deliveries = frame.deliveries;
    if (change === "no deliveries") {
        deliveries = new Run<FrameDelivery, VerifiedPool>(0, 0);
    }
    if (change === "duplicate delivery") {
        let twice = new IdList<FrameDelivery>();
        twice.append(first);
        twice.append(first);
        deliveries = facts.pool.run(twice);
    }
    const details = new FrameDetails(outstanding, ready, deliveries, close);
    facts.frames.add(new Frame(point, frame.live, frame.waiting, details));
}

function twistUse(facts: mut<Facts>, change: string): void {
    const at = new Id<OperationRow>(11);
    const row = facts.operations.at(at);
    const uses =
        change === "wrong use" ? facts.operations.at(new Id<OperationRow>(10)).uses : new Run<Use, VerifiedPool>(0, 0);
    const revised = new OperationFacts(row.outcome, row.starts, row.live, row.continuations, uses);
    facts.operations.exchange(at, revised);
}

function twistLive(facts: mut<Facts>, change: string): void {
    const owner = facts.live.pop();
    const at = new Id<Place>(0);
    const backing = new Id<Place>(3);
    const path = new SupportDetails(null, new Run<Step, VerifiedPool>(0, 0), false, false);
    const support = facts.supports.add(new Support(at, backing, readPassing, path, null));
    const supports = change === "lost backing" ? facts.pool.single(support) : owner.supports;
    const indices = change === "lost index" ? facts.pool.single(new Id<Slot>(3)) : owner.indices;
    const live = new LivePath(supports, indices, owner.last, false);
    facts.live.add(new LivePlace(at, true, null, live));
}

function twistRoute(facts: mut<Facts>, change: string): void {
    const at = new Id<OperationRow>(6);
    const jump = facts.pool.at(facts.operations.at(at).starts, 0);
    if (change === "false exclusion") {
        facts.answers.exchange(jump, new Impossible(facts.proofs.add(new Unreachable())));
    }
    if (change === "break to step") {
        const loop = new Id<LoopMark>(0);
        const route = facts.routes.add(new Route(new Breaking(loop), null, new LoopStep(loop)));
        facts.arrivals.append(new Context(null, null));
        facts.answers.exchange(jump, new Possible(route));
    }
    if (change === "exchange jump") {
        const loop = new Id<LoopMark>(0);
        const route = facts.routes.add(new Route(new Continuing(loop), null, new LoopStep(loop)));
        facts.arrivals.append(new Context(null, null));
        facts.answers.exchange(jump, new Possible(route));
    }
    if (change === "stale reply") {
        const waiting = new Id<Waiting>(0);
        const route = facts.routes.add(new Route(new Normal(), null, new ResumeWaiting(waiting)));
        facts.arrivals.append(new Context(null, null));
        const end = facts.operations.at(new Id<OperationRow>(12)).starts;
        facts.answers.exchange(facts.pool.at(end, 1), new Possible(route));
    }
    if (change === "forget ticket" || change === "end ticket twice") {
        const starts = facts.operations.at(new Id<OperationRow>(0)).starts;
        const start = facts.pool.at(starts, 0);
        const answer = facts.answers.at(start);
        if (!is<Possible>(answer)) {
            return;
        }
        const old: Route = facts.routes.at(answer.route);
        const arrival: Context = facts.arrivals.at(answer.route);
        const end: Action = facts.actions.at(new Id<Action>(1));
        const first =
            change === "forget ticket"
                ? null
                : facts.actions.add(new Action(end.scope, end.work, old.first, end.failure, end.changes));
        const route = facts.routes.add(new Route(old.reason, first, old.to));
        facts.arrivals.append(arrival);
        facts.answers.exchange(start, new Possible(route));
    }
    if (change === "cut cleanup") {
        const frame = facts.frames.at(new Id<Frame>(0));
        const start = frame.close;
        const answer = facts.answers.at(start);
        if (!is<Possible>(answer)) {
            return;
        }
        const old: Route = facts.routes.at(answer.route);
        const arrival: Context = facts.arrivals.at(answer.route);
        const route = facts.routes.add(new Route(old.reason, null, old.to));
        facts.arrivals.append(arrival);
        facts.answers.exchange(start, new Possible(route));
    }
}

// Both the ticket and the task start with a duty on acquisition. A failed
// check still owns the ticket, and a close also owes the outstanding task.
export function ticketOwners(change: string): boolean {
    let facts = ticketFacts();
    twistRoute(facts, change);
    const code = new Verified(ticketBody(), move(facts));
    let duties = new ReplayDuties(code, ordinaryForm, 0);
    duties.owner(new Id<Slot>(0), false, false);
    duties.owner(new Id<Slot>(4), false, false);
    return duties.replay(null, null);
}

export function ticketMutation(change: string): boolean {
    let facts = ticketFacts();
    let body = ticketBody();
    if (change === "missing error") {
        body.error = null;
    }
    twistIntervals(facts, change);
    if (change === "missing action use") {
        facts.actionUses.exchange(new Id<Action>(1), new Run<Use, VerifiedPool>(0, 0));
    }
    if (change === "lost backing" || change === "lost index") {
        twistLive(facts, change);
    }
    if (change === "wrong use" || change === "swapped uses") {
        twistUse(facts, change);
    }
    twistFrame(facts, change);
    twistRoute(facts, change);
    changeWait(facts, change);
    const checked = new Verified(move(body), move(facts));
    return validateBody(checked, null);
}

export function transfers(change: string): boolean {
    const loop = new Id<LoopMark>(0);
    const other = new Id<LoopMark>(1);
    const error = new Id<Slot>(1);
    const handler = new Handler(new Id<OperationRow>(0), error);
    if (change === "break") {
        return validPair(new Route(new Breaking(loop), null, new AfterLoop(loop)));
    }
    if (change === "continue") {
        return validPair(new Route(new Continuing(loop), null, new LoopStep(loop)));
    }
    if (change === "continue step") {
        return validPair(new Route(new Continuing(loop), null, new LoopBody(loop)));
    }
    if (change === "break to step") {
        return validPair(new Route(new Breaking(loop), null, new LoopStep(loop)));
    }
    if (change === "continue after") {
        return validPair(new Route(new Continuing(loop), null, new AfterLoop(loop)));
    }
    if (change === "other loop") {
        return validPair(new Route(new Continuing(loop), null, new LoopStep(other)));
    }
    if (change === "close to handler") {
        return validPair(new Route(new ClosingBody(error), null, handler));
    }
    const why: Raising | ClosingBody = change === "closed as ordinary" ? new Raising(error) : new ClosingBody(error);
    const lost = change === "lost close error" ? null : change === "changed error" ? new Id<Slot>(2) : error;
    const route = new Route(why, null, new Closer(lost));
    return validPair(route) && validFailure(true, route);
}

function changeWait(f: mut<Facts>, change: string): void {
    const task = new Id<OperationRow>(11);
    const failure = f.pool.at(f.operations.at(task).starts, 1);
    const waiting = new Id<Waiting>(1);
    const error = new Id<Slot>(1);
    if (change === "false finalizer" || change === "stale arrival") {
        const wrong = new Id<Waiting>(0);
        const reason = new Raising(error);
        const route = f.routes.add(
            new Route(reason, null, new Finalizer(change === "false finalizer" ? wrong : waiting)),
        );
        f.arrivals.append(new Context(wrong, null));
        f.answers.exchange(failure, new Possible(route));
    }
    if (change === "other protect") {
        const old = f.waiting.pop();
        f.waiting.add(new Waiting(task, old.reason, old.resume, old.parent, old.closing));
    }
    if (change === "handler beside") {
        const to = new Handler(new Id<OperationRow>(3), error);
        const route = f.routes.add(new Route(new Raising(error), null, to));
        f.arrivals.append(new Context(null, null));
        f.answers.exchange(failure, new Possible(route));
    }
}

// Test the matched transfer itself. The operation leaves the inner
// finalizer. Its loop either belongs to an outer finalizer or encloses it.
export function nestedTransfer(change: string): boolean {
    let rows = proofRows();
    rows.scopes.add(new ScopeMark());
    const mark = rows.loops.add(new LoopMark());
    const empty = new Block(0, 0);
    const error = new Id<Slot>(0);
    const within = change === "local break" || change === "drop outer";
    const leaves = change === "leave close" || change === "keep close";
    const jump = within || leaves || change === "break outward";
    const source = add(rows, jump ? new Leave(new BreakExit(mark)) : new Leave(new ThrowExit(error)));
    const target = one(rows, source);
    const inner = add(rows, new Protect(empty, null, new Finally(error, target)));
    const nested = one(rows, inner);
    const loop = add(rows, new Loop(mark, nested, empty));
    const phase = one(rows, loop);
    const outer = add(rows, new Protect(within ? empty : phase, null, new Finally(error, within ? phase : empty)));
    const root = one(rows, outer);
    const body = proofBody(move(rows), new Run<Slot, BodyPool>(0, 0), new Run<Slot, BodyPool>(0, 0), null, root);
    let f = new Facts(neverFails);
    f.blocks = blockOccurrences(body);
    const closing = within || leaves ? f.closings.add(new Closing(source, null)) : null;
    const back = f.routes.add(new Route(new Normal(), null, new Completed(outer)));
    const parent = within ? f.waiting.add(new Waiting(outer, new ClosingBody(null), back, null, closing)) : null;
    const reason: Normal | ClosingBody = leaves ? new ClosingBody(null) : new Normal();
    const current = f.waiting.add(new Waiting(inner, reason, back, parent, closing));
    const cut = new Start(new Edge(source, wayLeft), current, closing);
    f.arrivals.append(new Context(null, null));
    const route = jump
        ? new Route(new Breaking(mark), null, new AfterLoop(mark))
        : new Route(new Raising(error), null, new CallerError(error));
    const resume = f.routes.add(route);
    let answer = new Possible(resume);
    if (jump) {
        const kept = (within && change !== "drop outer") || change === "keep close";
        f.arrivals.append(new Context(kept ? parent : null, kept ? closing : null));
    } else {
        f.arrivals.append(new Context(null, null));
        const w = f.waiting.add(
            new Waiting(outer, new Raising(error), resume, change === "keep displaced" ? current : null, null),
        );
        answer = new Possible(f.routes.add(new Route(new Raising(error), null, new Finalizer(w))));
        f.arrivals.append(new Context(w, null));
    }
    const checked = new Verified(move(body), move(f));
    let blocks = new Blocks(
        checked.facts.blocks.count(),
        checked.body.rows.operations.count(),
        1,
        checked.body.scopeCount(),
    );
    return blocks.check(checked) && validContext(checked, blocks, cut, answer);
}

// Read index, take incoming value, put at the destination. The old end
// itself reads the index and ends the occupied element.
export function indexedUses(change: string): boolean {
    let rows = proofRows();
    const scope = rows.scopes.add(new ScopeMark());
    const type = new Id<TypeRow>(0);
    const value = rows.slots.add(new Slot(temporarySlot, type, ownedPassing, null, scope));
    const old = rows.slots.add(new Slot(localSlot, type, ownedPassing, null, scope));
    const index = rows.slots.add(new Slot(localSlot, type, ownedPassing, null, scope));
    const step = rows.steps.add(new ElementStep(index, type, null));
    const path = rows.pool.single(step);
    const place = rows.places.add(new Place(old, path, type));
    const write = add(rows, new Write(place, value, null));
    const root = one(rows, write);
    const body = proofBody(move(rows), new Run<Slot, BodyPool>(0, 0), new Run<Slot, BodyPool>(0, 0), null, root);
    let f = new Facts(neverFails);
    const read = new UseDetails(
        new None(),
        readPassing,
        new Run<Support, VerifiedPool>(0, 0),
        new Run<Start, VerifiedPool>(0, 0),
    );
    const take = new UseDetails(
        place,
        ownedPassing,
        new Run<Support, VerifiedPool>(0, 0),
        new Run<Start, VerifiedPool>(0, 0),
    );
    const put = new UseDetails(
        new None(),
        ownedPassing,
        new Run<Support, VerifiedPool>(0, 0),
        new Run<Start, VerifiedPool>(0, 0),
    );
    let uses = new IdList<Use>();
    if (change !== "missing read") {
        uses.append(f.uses.add(new Use(write, 0, useRead, change === "root" ? old : index, read)));
    }
    const takeOrder = uses.count();
    uses.append(f.uses.add(new Use(write, takeOrder, useTake, value, change === "recipient" ? put : take)));
    const putOrder = uses.count();
    uses.append(f.uses.add(new Use(write, putOrder, usePut, place, put)));
    const run = f.pool.run(uses);
    f.operations.append(
        new OperationFacts(
            new Outcome(true, false, true),
            new Run<Start, VerifiedPool>(0, 0),
            new Run<LivePlace, VerifiedPool>(0, 0),
            new Run<Waiting, VerifiedPool>(0, 0),
            run,
        ),
    );
    const release = f.releases.add(new Release(place, type, always, false, false));
    const no = new Impossible(f.proofs.add(new NoSuchOutcome()));
    const end = f.actions.add(
        new Action(scope, new RunEnd(release), null, no, new Run<FlagChange, VerifiedPool>(0, 0)),
    );
    let ends = new IdList<Use>();
    if (change !== "missing end read") {
        ends.append(f.uses.add(new Use(end, 0, useRead, index, read)));
    }
    const endOrder = ends.count();
    ends.append(f.uses.add(new Use(end, endOrder, useEnd, place, put)));
    f.actionUses.append(f.pool.run(ends));
    const checked = new Verified(move(body), move(f));
    return validEvidence(checked);
}

export function guardedChanges(cycle: boolean): boolean {
    let facts = ticketFacts();
    const at = new Id<Start>(0);
    const first = new Id<Flag>(0);
    const second = new Id<Flag>(1);
    const left = facts.changes.add(new FlagChange(at, second, first, true));
    const right = facts.changes.add(new FlagChange(at, cycle ? first : null, second, true));
    facts.flags.add(new Flag(rootScope(), false, facts.pool.single(left)));
    facts.flags.add(new Flag(rootScope(), false, facts.pool.single(right)));
    const code = new Verified(ticketBody(), move(facts));
    return validEvidence(code);
}

export function reborrow(source: boolean, writable: boolean): boolean {
    let rows = proofRows();
    const scope = rows.scopes.add(new ScopeMark());
    const union = new Id<TypeRow>(0);
    const arm = new Id<TypeRow>(1);
    const slot = rows.slots.add(new Slot(localSlot, union, source ? mutablePassing : readPassing, null, scope));
    const access = writable ? mutablePassing : readPassing;
    const result = rows.slots.add(new Slot(temporarySlot, arm, access, null, scope));
    let path = new IdList<Step>();
    path.append(rows.steps.add(new TargetStep(union)));
    path.append(rows.steps.add(new ArmStep(arm)));
    const steps = rows.pool.run(path);
    const place = rows.places.add(new Place(slot, steps, arm));
    add(rows, new Borrow(result, place, access, arm));
    return validOperands(rows);
}
