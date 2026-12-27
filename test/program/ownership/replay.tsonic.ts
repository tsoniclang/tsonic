import { ordinaryForm } from "../../../src/core/bodies/function.js";
import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { zeros } from "../../../src/base/identity/uint32-vector.js";
import { Body, BodyRows } from "../../../src/core/bodies/body.js";
import { Edge, wayNo, wayYes } from "../../../src/core/bodies/edge.js";
import { Action, always, ByFlag, Flag, FlagChange, type LivePlace, Release, RunEnd } from "../../../src/core/bodies/release.js";
import { Facts, OperationFacts, Outcome, releaseFailureOnly, type Use, Verified } from "../../../src/core/bodies/verified.js";
import { Caller, CallerError, Context, EnterBody, Impossible, Next, Normal, NoSuchOutcome, Possible, Raising, ResumeWaiting,
    Route, type Site, Start, Void, Waiting } from "../../../src/core/bodies/ways.js";
import { Choose } from "../../../src/core/operations/control.js";
import { OperationRow } from "../../../src/core/operations/operation.js";
import { Block } from "../../../src/core/storage/block.js";
import { rootScope, ScopeMark } from "../../../src/core/storage/marks.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import { Place, type Step } from "../../../src/core/storage/place.js";
import { Run } from "../../../src/core/storage/run.js";
import { InputSlot, Slot } from "../../../src/core/storage/slot.js";
import { move, type mut, type uint32 } from "../../../src/platform/core.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { ownedPassing, type TypeRow } from "../../../src/types/rows/type-rows.js";
import { replay } from "../../../src/verify/checks/occupancy.js";
import { validShortening } from "../../../src/verify/checks/evidence.js";
import { BuiltInTarget, Call } from "../../../src/core/operations/call.js";
import { descendingIndex, EndRemaining, Range, RemainingParts, reverseDeclaration, Whole } from "../../../src/core/bodies/release.js";
import { builtClear } from "../../../src/types/builtins/operations.js";

function start(f: mut<Facts>, site: Site, route: Route): Id<Start> {
    const id = f.starts.add(new Start(site, null, null));
    f.answers.append(new Possible(f.routes.add(route)));
    f.arrivals.append(new Context(null, null));
    return id;
}

function observe(f: mut<Facts>, ids: IdList<Start>): void {
    const starts = f.pool.run(ids);
    f.operations.append(new OperationFacts(new Outcome(true, false, true), starts,
        new Run<LivePlace>(0, 0), new Run<Waiting>(0, 0), new Run<Use>(0, 0)));
}

function end(f: mut<Facts>, guard: boolean, change: string, next: Id<Action> | null): Id<Action> {
    const at = new Id<Action>(f.actions.count());
    const bit = new Id<Flag>(0);
    const flag = guard && change === "other flag" ? new Id<Flag>(1) : bit;
    const release = f.releases.add(new Release(new Id<Place>(0), new Id<TypeRow>(0),
        guard && change !== "always" ? new ByFlag(flag) : always, false));
    const no = new Impossible(f.proofs.add(new NoSuchOutcome()));
    let cuts = new Run<FlagChange>(0, 0);
    if (guard || change !== "missing cut") cuts = f.pool.single(f.changes.add(new FlagChange(at, null, bit, false)));
    return f.actions.add(new Action(rootScope(), new RunEnd(release), next, no, cuts));
}

// One path ends the input. The other still has it. The common exit
// therefore needs the same flag as the first end cleared.
export function joined(change: string): boolean {
    let rows = new BodyRows();
    const scope = rows.scopes.add(new ScopeMark());
    const type = new Id<TypeRow>(0);
    const input = rows.slots.add(new Slot(new InputSlot(0), type, ownedPassing, null, scope));
    const place = rows.places.add(new Place(input, new Run<Step>(0, 0), type));
    const empty = new Block(0, 0);
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const choice = rows.operations.add(new OperationRow(origin, new Choose(place, empty, empty)));
    const join = rows.operations.add(new OperationRow(origin, new Choose(place, empty, empty)));
    let ops = new IdList<OperationRow>();
    ops.append(choice);
    ops.append(join);
    const root = rows.block(ops);
    const inputs = rows.pool.single(input);
    const body = new Body(move(rows), inputs, new Run<Slot>(0, 0), null, root);
    let f = new Facts(releaseFailureOnly);
    start(f, new EnterBody(), new Route(new Normal(), null, new Next(choice)));
    const first = end(f, false, change, null);
    let arms = new IdList<Start>();
    arms.append(start(f, new Edge(choice, wayYes), new Route(new Normal(), first, new Next(join))));
    arms.append(start(f, new Edge(choice, wayNo), new Route(new Normal(), null, new Next(join))));
    observe(f, arms);
    const twice = change === "twice" ? end(f, false, change, null) : null;
    const last = end(f, true, change, twice);
    let exit = new IdList<Start>();
    exit.append(start(f, new Edge(join, wayYes), new Route(new Normal(), last, new Caller(new Void()))));
    observe(f, exit);
    f.flags.add(new Flag(scope, true, new Run<FlagChange>(0, f.changes.count())));
    if (change === "other flag") f.flags.add(new Flag(scope, true, new Run<FlagChange>(0, 0)));
    let duties = zeros(1);
    duties.replace(0, 1);
    return replay(new Verified(move(body), move(f)), duties, ordinaryForm);
}

// Every end can fail. Its failure route begins at the SAME suffix as
// its success. Enumerating the outcomes would visit 2^40 leaves.
export function tails(change: string): boolean {
    let rows = new BodyRows();
    let f = new Facts(releaseFailureOnly);
    let duties = zeros(40);
    const scope = rows.scopes.add(new ScopeMark());
    const type = new Id<TypeRow>(0);
    let inputs = new IdList<Slot>();
    let head: Id<Action> | null = null;
    for (let i: uint32 = 0; i < 40; i += 1) {
        const slot = rows.slots.add(new Slot(new InputSlot(i), type, ownedPassing, null, scope));
        inputs.append(slot);
        duties.replace(i, 1);
        const place = rows.places.add(new Place(slot, new Run<Step>(0, 0), type));
        const release = f.releases.add(new Release(place, type, always, false));
        const rest = i === 18 && change === "leak" ? null : head;
        const fail = f.routes.add(new Route(new Raising(slot), rest, new CallerError(slot)));
        f.arrivals.append(new Context(null, null));
        head = f.actions.add(new Action(scope, new RunEnd(release), head, new Possible(fail), new Run<FlagChange>(0, 0)));
    }
    if (change === "cycle") {
        const resume = new Id<Route>(f.routes.count());
        const waiting = f.waiting.add(new Waiting(new Id<OperationRow>(0), new Normal(), resume, null, null));
        start(f, new EnterBody(), new Route(new Normal(), null, new ResumeWaiting(waiting)));
    } else start(f, new EnterBody(), new Route(new Normal(), head, new Caller(new Void())));
    const args = rows.pool.run(inputs);
    const body = new Body(move(rows), args, new Run<Slot>(0, 0), null, new Block(0, 0));
    return replay(new Verified(move(body), move(f)), duties, ordinaryForm);
}

export function shortening(change: string): boolean {
    let rows = new BodyRows();
    const scope = rows.scopes.add(new ScopeMark());
    const type = new Id<TypeRow>(0);
    const slot = rows.slots.add(new Slot(new InputSlot(0), type, ownedPassing, null, scope));
    const other = rows.slots.add(new Slot(new InputSlot(1), type, ownedPassing, null, scope));
    const value = rows.taken.add(slot);
    const call = new Call(null, new BuiltInTarget(builtClear, type, null), rows.pool.single(value));
    const row = new OperationRow(new Origin(new Id<Node>(0), roleWritten), call);
    const id = rows.operations.add(row);
    const second = rows.operations.add(row);
    const root = rows.pool.single(id);
    const body = new Body(move(rows), new Run<Slot>(0, 0), new Run<Slot>(0, 0), null, new Block(root.first, 1));
    let f = new Facts(releaseFailureOnly);
    const live = change === "bounds" ? new Range(second) : new Range(id);
    const order = change === "order" ? reverseDeclaration : descendingIndex;
    const parts = f.parts.add(new RemainingParts(change === "source" ? other : slot, change === "whole" ? new Whole() : live, order));
    const no = new Impossible(f.proofs.add(new NoSuchOutcome()));
    const action = f.actions.add(new Action(scope, new EndRemaining(parts), null, no, new Run<FlagChange>(0, 0)));
    const code = new Verified(move(body), move(f));
    return validShortening(code, id, change === "missing" ? null : action);
}
