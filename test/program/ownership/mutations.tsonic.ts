import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { Action, type Always, always, ByFlag, type IfReady, type Flag, type FlagChange, ifReady, Install, Release, RunEnd, type ScopeExit } from "../../../src/core/bodies/release.js";
import { Facts, neverFails, releaseFailureOnly, Verified } from "../../../src/core/bodies/verified.js";
import { type Answer, Caller, CallerError, Completed, Context, Empty, EnterBody, First, Impossible, Normal, NoSuchOutcome, Possible,
    type Proof, Raising, Route, type Site, Start, type StartId, Unreachable, Void } from "../../../src/core/bodies/ways.js";
import { Write } from "../../../src/core/operations/transfer.js";
import { validInstall } from "../../../src/verify/checks/departures.js";
import { Body, BodyRows } from "../../../src/core/bodies/body.js";
import { Join } from "../../../src/core/operations/build.js";
import { below, Bound, Find, through } from "../../../src/core/operations/compute.js";
import { NamedElement, OtherElements, UnpackList } from "../../../src/core/operations/parts.js";
import { Split } from "../../../src/core/operations/split.js";
import { BreakExit, ContinueExit, Leave, Loop, ReturnExit, Scope } from "../../../src/core/operations/control.js";
import { type Operation, type OperationId, OperationRow } from "../../../src/core/operations/operation.js";
import { AggregateConstant, CallableConstant, ChangedElement, type Constant, FilledConstant, StaticConstant, TextConstant } from "../../../src/core/storage/constant.js";
import { InstanceKey } from "../../../src/core/storage/key.js";
import { CallSignature, Input } from "../../../src/core/storage/signature.js";
import { Block } from "../../../src/core/storage/block.js";
import { LoopMark, ScopeMark, rootScope } from "../../../src/core/storage/marks.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import { ElementStep, Place, type Step, type Taken } from "../../../src/core/storage/place.js";
import { Run } from "../../../src/core/storage/run.js";
import { CaptureSlot, InputSlot, Slot, localSlot, temporarySlot } from "../../../src/core/storage/slot.js";
import { move, type mut, type uint32 } from "../../../src/platform/core.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { ProgramRows } from "../../../src/program/rows/program.js";
import { matchesRequirement, validValueGraph } from "../../../src/program/assembly/validation.js";
import type { ResultBinding } from "../../../src/types/rows/origins.js";
import { ownedPassing, readPassing, type TypeRow } from "../../../src/types/rows/type-rows.js";
import { validateBody, validLocals, validOperands, validTree } from "../../../src/verify/checks/coverage.js";

function add(rows: mut<BodyRows>, op: Operation): OperationId {
    return rows.operations.add(new OperationRow(new Origin(new Id<Node>(0), roleWritten), op));
}

function one(rows: mut<BodyRows>, id: OperationId): Block {
    let ids = new IdList<OperationRow>();
    ids.append(id);
    return rows.block(ids);
}

export function loopTree(change: string): boolean {
    let rows = new BodyRows();
    rows.scopes.add(new ScopeMark());
    const empty = new Block(0, 0);
    if (change === "overrun") return validTree(rows, new Block(0xffff_ffff, 2));
    if (change === "empty") return validTree(rows, empty);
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
    if (change === "cycle") body = one(rows, new Id<OperationRow>(1));
    if (change === "foreign child") body = one(rows, new Id<OperationRow>(44));
    if (change === "orphan") body = empty;
    const loop = add(rows, new Loop(outer, body, change === "duplicate" ? body : empty));
    let root = new IdList<OperationRow>();
    root.append(loop);
    if (change === "inactive break") root.append(add(rows, new Leave(new BreakExit(mark))));
    else if (change === "inactive continue") root.append(add(rows, new Leave(new ContinueExit(mark))));
    else if (change === "root reused") root.append(add(rows, new Scope(rootScope(), empty)));
    else if (change === "foreign scope") root.append(add(rows, new Scope(new Id<ScopeMark>(1), empty)));
    else root.append(add(rows, new Leave(new ReturnExit(null))));
    const block = rows.block(root);
    return validTree(rows, block);
}

export function localRows(change: string): boolean {
    let rows = new BodyRows();
    const root = rows.scopes.add(new ScopeMark());
    const type = new Id<TypeRow>(0);
    const input = rows.slots.add(new Slot(new InputSlot(change === "argument index" ? 1 : 0), type, ownedPassing, null, root));
    const capture = rows.slots.add(new Slot(new CaptureSlot(change === "capture index" ? 1 : 0), type, ownedPassing, null, root));
    const scope = change === "owner scope" ? new Id<ScopeMark>(2) : root;
    const local = rows.slots.add(new Slot(localSlot, type, ownedPassing, null, scope));
    const steps = change === "step run" ? new Run<Step>(0xffff_ffff, 1) : change === "step" ? rows.pool.single(new Id<Step>(0)) : new Run<Step>(0, 0);
    rows.places.add(new Place(change === "slot" ? new Id<Slot>(3) : local, steps, type));
    const inputs = change === "input run" ? new Run<Slot>(0xffff_ffff, 1) : change === "absent input" ? new Run<Slot>(0, 0) : rows.pool.single(input);
    const captures = rows.pool.single(capture);
    const body = new Body(move(rows), inputs, captures, null, new Block(0, 0));
    return validLocals(body);
}

// Values can point forwards, backwards and twice to the same component.
// The graph test is independent of the type layout check.
export function constantGraph(change: string): boolean {
    let rows = new ProgramRows();
    const type = new Id<TypeRow>(0);
    const first = new Id<Constant>(0);
    const second = new Id<Constant>(1);
    if (change === "component run") rows.constants.add(new AggregateConstant(type, new Run<Constant>(0xffff_ffff, 2)));
    else if (change === "change run") rows.constants.add(new FilledConstant(type, new Run<ChangedElement>(0xffff_ffff, 2)));
    else if (change === "self" || change === "cycle" || change === "forward") {
        const edge = rows.pool.single(change === "self" ? first : second);
        rows.constants.add(new AggregateConstant(type, edge));
        if (change === "cycle") rows.constants.add(new AggregateConstant(type, rows.pool.single(first)));
        else rows.constants.add(new TextConstant("leaf"));
    } else {
        rows.constants.add(new TextConstant("leaf"));
        if (change === "open") rows.constants.add(new StaticConstant(type, type));
        else if (change === "missing function") rows.constants.add(new CallableConstant(type, new Id<InstanceKey>(0)));
        else if (change === "dag" || change === "deep" || change === "bad child") {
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
        actual.append(rows.inputs.add(new Input(change === "input" ? seen : type, change === "mode" ? readPassing : ownedPassing)));
    }
    const run = change === "input run" ? new Run<Input>(0xffff_ffff, 2) : rows.pool.run(actual);
    const implementation = new CallSignature(run, change !== "receiver", change === "result" ? seen : type,
        change === "access" ? readPassing : ownedPassing, change === "origins" ? new Id<ResultBinding>(1) : origins);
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
    if (change === "constants") other = constant;
    if (change === "duplicate") other = slot;
    if (change === "local") other = new Id<Slot>(3);
    if (change === "unknown slot") other = new Id<Slot>(4);
    if (change === "unknown constant") other = new Id<Constant>(1);
    parts.append(change === "unknown taken" ? new Id<Taken>(2) : rows.taken.add(other));
    const run = change === "bad run" ? new Run<Taken>(0xffff_ffff, 2) : rows.pool.run(parts);
    add(rows, new Join(new Id<Slot>(change === "missing result" ? 4 : 2), run));
}

export function operands(change: string): boolean {
    let rows = new BodyRows();
    const scope = rows.scopes.add(new ScopeMark());
    const type = new Id<TypeRow>(0);
    const source = rows.slots.add(new Slot(temporarySlot, type, ownedPassing, null, scope));
    const first = rows.slots.add(new Slot(temporarySlot, type, ownedPassing, null, scope));
    const second = rows.slots.add(new Slot(temporarySlot, type, ownedPassing, null, scope));
    const local = rows.slots.add(new Slot(localSlot, type, ownedPassing, null, scope));
    const key = new Id<Constant>(0);
    if (change === "split" || change === "aliased split" || change === "local split") {
        add(rows, new Split(first, change === "aliased split" ? first : change === "local split" ? local : second, source, key, true));
    } else if (change === "list" || change === "reversed" || change === "outside" || change === "aliased output"
        || change === "missing element" || change === "tail alias") {
        const parts = listParts(rows, change);
        add(rows, parts);
    } else if (change === "presence" || change === "optional" || change === "required"
        || change === "missing map" || change === "ambiguous find") {
        const map = rows.places.add(new Place(local, new Run<Step>(0, 0), type));
        add(rows, new Find(first, change === "missing map" ? new Id<Place>(1) : map, key,
            change === "required" || change === "ambiguous find", change === "optional" || change === "ambiguous find"));
    } else addJoin(rows, change);
    return validOperands(rows, 1);
}

export function indexed(change: string): boolean {
    let rows = new BodyRows();
    const scope = rows.scopes.add(new ScopeMark());
    const type = new Id<TypeRow>(0);
    const index = rows.slots.add(new Slot(temporarySlot, type, ownedPassing, null, scope));
    const other = rows.slots.add(new Slot(temporarySlot, type, ownedPassing, null, scope));
    const at = rows.places.add(new Place(change === "other index" ? other : index, new Run<Step>(0, 0), type));
    const zero = new Id<Constant>(0);
    const one = new Id<Constant>(1);
    const fixed = change === "constant" || change === "other constant";
    const bound = new Bound(fixed ? zero : at, one, change === "through" ? through : below, true, change === "acknowledged");
    if (change === "wrong operation") add(rows, new Leave(new ReturnExit(null)));
    else if (change !== "no check") add(rows, bound);
    rows.steps.add(new ElementStep(fixed ? change === "other constant" ? one : zero : index, type, change === "static" ? null : 0));
    const body = new Body(move(rows), new Run<Slot>(0, 0), new Run<Slot>(0, 0), null, new Block(0, 0));
    return validLocals(body);
}

function boundary(facts: mut<Facts>, site: Site, answer: Answer, change: string): StartId {
    const id = facts.starts.add(new Start(site, null, null));
    if (change !== "missing answer") facts.answers.append(answer);
    if (change !== "missing spans") facts.spans.append(new Run<ScopeExit>(0, 0));
    if (change !== "missing replaced") facts.replaced.append(null);
    return id;
}

// With no operations there are two transfers. The root is entered and then
// its empty occurrence returns void. They have different destinations.
export function emptyBody(change: string): boolean {
    let rows = new BodyRows();
    rows.scopes.add(new ScopeMark());
    const root = new Block(0, 0);
    const body = new Body(move(rows), new Run<Slot>(0, 0), new Run<Slot>(0, 0), null, root);
    let facts = new Facts(neverFails);
    const block = facts.blocks.add(root);
    const enter = facts.routes.add(new Route(new Normal(), null, new First(block)));
    const end = facts.routes.add(new Route(new Normal(), null, new Caller(new Void())));
    facts.arrivals.append(new Context(null, null));
    if (change !== "no arrival") facts.arrivals.append(new Context(null, null));
    let ids = new IdList<Start>();
    if (change !== "no entry") ids.append(boundary(facts, new EnterBody(), new Possible(enter), "valid"));
    let answer: Answer = new Possible(end);
    if (change === "invented proof") answer = new Impossible(facts.proofs.add(new Unreachable()));
    if (change === "absent proof") answer = new Impossible(new Id<Proof>(0));
    if (change === "foreign route") answer = new Possible(new Id<Route>(2));
    if (change === "cycle") answer = new Possible(enter);
    const empty = new Empty(change === "foreign block" ? new Id<Block>(1) : block);
    if (change !== "no empty") {
        const id = boundary(facts, empty, answer, change);
        if (change !== "omitted boundary") ids.append(id);
        if (change === "duplicate") ids.append(boundary(facts, empty, answer, "valid"));
    }
    if (change === "duplicate answer") facts.answers.append(answer);
    if (change === "bad boundary") ids.append(new Id<Start>(17));
    const list = facts.pool.run(ids);
    if (change === "other scope") facts.boundaries.append(new Run<Start>(0, 0));
    facts.boundaries.append(list);
    const checked = new Verified(move(body), move(facts));
    return validateBody(checked);
}

// One occupied store. The successful and failing disposal both retain
// exactly the same pending installation. The failed route propagates error.
export function replacePlan(change: string): boolean {
    let rows = new BodyRows();
    const scope = rows.scopes.add(new ScopeMark());
    const type = new Id<TypeRow>(0);
    const value = rows.slots.add(new Slot(temporarySlot, type, ownedPassing, null, scope));
    const old = rows.slots.add(new Slot(localSlot, type, ownedPassing, null, scope));
    const place = rows.places.add(new Place(old, new Run<Step>(0, 0), type));
    const write = add(rows, new Write(place, value, null));
    const root = one(rows, write);
    const body = new Body(move(rows), new Run<Slot>(0, 0), new Run<Slot>(0, 0), null, root);
    let facts = new Facts(releaseFailureOnly);
    const no = new Impossible(facts.proofs.add(new NoSuchOutcome()));
    const changes = new Run<FlagChange>(0, 0);
    const work = new Install(change === "wrong write" ? new Id<OperationRow>(1) : write, change === "wrong slot" ? old : value,
        change === "foreign place" ? new Id<Place>(1) : place);
    const next = change === "install twice" ? facts.actions.add(new Action(scope, work, null, no, changes)) : null;
    const install = facts.actions.add(new Action(scope, work, next,
        change === "install fails" ? new Possible(new Id<Route>(0)) : no, changes));
    const bad = change === "repeated end" ? new Id<Action>(1) : change === "failure loses value" ? null : install;
    const fail = facts.routes.add(new Route(new Raising(old), bad, new CallerError(old)));
    let guard: Always | IfReady | ByFlag = always;
    if (change === "if ready") guard = ifReady;
    if (change === "wrong flag") guard = new ByFlag(new Id<Flag>(0));
    const release = facts.releases.add(new Release(place, type, guard, false));
    const first = facts.actions.add(new Action(scope, new RunEnd(release), change === "missing install" ? null : install,
        new Possible(fail), changes));
    const route = new Route(new Normal(), change === "first store" ? install : first,
        change === "aliased success" ? new Caller(new Void()) : new Completed(write));
    const checked = new Verified(move(body), move(facts));
    return validInstall(checked, write, route);
}
