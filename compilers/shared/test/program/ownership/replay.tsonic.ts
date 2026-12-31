import { proofRows, proofOperation, proofBody } from "../../lowering/proof.tsonic.js";
import { Begin } from "../../../src/core/operations/build.js";
import { Occupants, Rounds } from "../../../src/verify/checks/occupants.js";
import { checkedConditions, type ConditionFacts } from "../../../src/verify/places/conditions.js";
import { type Duty, dutyNothing, dutyFinish } from "../../../src/verify/state/evidence.js";
import type { ConstantId } from "../../../src/core/storage/constant.js";
import { Test } from "../../../src/core/operations/compute.js";
import { Write } from "../../../src/core/operations/transfer.js";
import type { TypeId } from "../../../src/types/rows/type-rows.js";
import { temporarySlot } from "../../../src/core/storage/slot.js";
import { wayCompleted } from "../../../src/core/bodies/edge.js";
import { constructorForm, ordinaryForm } from "../../../src/core/bodies/function.js";
import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { zeros } from "../../../src/base/identity/uint32-vector.js";

import { Edge, wayNo, wayYes } from "../../../src/core/bodies/edge.js";
import {
    Action,
    type Answer,
    Install,
    Replace,
    Select,
    type Support,
    always,
    ByFlag,
    Flag,
    FlagChange,
    type LivePlace,
    Release,
    RunEnd,
    Caller,
    CallerError,
    Context,
    EnterBody,
    Impossible,
    Next,
    Possible,
    ResumeWaiting,
    Route,
    type Site,
    Start,
    Waiting,
    descendingIndex,
    EndRemaining,
    Range,
    RemainingParts,
    reverseDeclaration,
    Whole,
} from "../../../src/core/bodies/release.js";
import {
    Facts,
    OperationFacts,
    Outcome,
    releaseFailureOnly,
    None,
    Use,
    UseDetails,
    usePut,
    useTake,
    Verified,
} from "../../../src/core/bodies/verified.js";
import { Normal, NoSuchOutcome, Raising, Void } from "../../../src/core/bodies/ways.js";
import { Choose } from "../../../src/core/operations/control.js";
import { OperationRow } from "../../../src/core/operations/operation.js";
import { Block } from "../../../src/core/storage/block.js";
import { rootScope, ScopeMark } from "../../../src/core/storage/marks.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import { FieldStep, Place, type Step } from "../../../src/core/storage/place.js";
import { Run, type BodyPool, type VerifiedPool } from "../../../src/core/storage/run.js";
import { InputSlot, Slot } from "../../../src/core/storage/slot.js";
import { Error, move, type mut, type uint32 } from "../../../src/platform/core.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { ownedPassing, type TypeRow } from "../../../src/types/rows/type-rows.js";
import { ReplayDuties } from "../../../src/verify/checks/occupancy.js";
import { validShortening } from "../../../src/verify/checks/evidence.js";
import { Call } from "../../../src/core/operations/call.js";
import { listClear, ListAction, MachineTarget } from "../../../src/core/operations/machine.js";

function start(f: mut<Facts>, site: Site, route: Route): Id<Start> {
    const id = f.starts.add(new Start(site, null, null));
    f.answers.append(new Possible(f.routes.add(route)));
    f.arrivals.append(new Context(null, null));
    return id;
}

function observe(f: mut<Facts>, ids: IdList<Start>): void {
    const starts = f.pool.run(ids);
    f.operations.append(
        new OperationFacts(
            new Outcome(true, false, true),
            starts,
            new Run<LivePlace, VerifiedPool>(0, 0),
            new Run<Waiting, VerifiedPool>(0, 0),
            new Run<Use, VerifiedPool>(0, 0),
        ),
    );
}

function end(f: mut<Facts>, guard: boolean, change: string, next: Id<Action> | null): Id<Action> {
    const at = new Id<Action>(f.actions.count());
    const bit = new Id<Flag>(0);
    const flag = guard && change === "other flag" ? new Id<Flag>(1) : bit;
    const release = f.releases.add(
        new Release(
            new Id<Place>(0),
            new Id<TypeRow>(0),
            guard && change !== "always" ? new ByFlag(flag) : always,
            false,
            false,
        ),
    );
    const no = new Impossible(f.proofs.add(new NoSuchOutcome()));
    let cuts = new Run<FlagChange, VerifiedPool>(0, 0);
    if (guard || change !== "missing cut") {
        cuts = f.pool.single(f.changes.add(new FlagChange(at, null, bit, false)));
    }
    return f.actions.add(new Action(rootScope(), new RunEnd(release), next, no, cuts));
}

// One path ends the input. The other still has it. The common exit
// therefore needs the same flag as the first end cleared.
export function joined(change: string): boolean {
    let rows = proofRows();
    const scope = rows.scopes.add(new ScopeMark());
    const type = new Id<TypeRow>(0);
    const input = rows.slots.add(new Slot(new InputSlot(0), type, ownedPassing, null, scope));
    const place = rows.places.add(new Place(input, new Run<Step, BodyPool>(0, 0), type));
    const empty = new Block(0, 0);
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const choice = proofOperation(rows, new OperationRow(origin, new Choose(place, empty, empty)));
    const join = proofOperation(rows, new OperationRow(origin, new Choose(place, empty, empty)));
    let ops = new IdList<OperationRow>();
    ops.append(choice);
    ops.append(join);
    const root = rows.block(ops);
    const inputs = rows.pool.single(input);
    const body = proofBody(move(rows), inputs, new Run<Slot, BodyPool>(0, 0), null, root);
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
    exit.append(
        start(
            f,
            new Edge(join, wayYes),
            new Route(new Normal(), change === "abandoned" ? null : last, new Caller(new Void())),
        ),
    );
    observe(f, exit);
    f.flags.add(new Flag(scope, true, new Run<FlagChange, VerifiedPool>(0, f.changes.count())));
    if (change === "other flag") {
        f.flags.add(new Flag(scope, true, new Run<FlagChange, VerifiedPool>(0, 0)));
    }
    const code = new Verified(move(body), move(f));
    let duties = new ReplayDuties(code, ordinaryForm, 0);
    duties.owner(input, false, false);
    return duties.replay(null, null);
}

// Every end can fail. Its failure route begins at the SAME suffix as
// its success. Enumerating the outcomes would visit 2^40 leaves.
export function tails(change: string): boolean {
    let rows = proofRows();
    let f = new Facts(releaseFailureOnly);
    const scope = rows.scopes.add(new ScopeMark());
    const type = new Id<TypeRow>(0);
    let inputs = new IdList<Slot>();
    let head: Id<Action> | null = null;
    for (let i: uint32 = 0; i < 40; i += 1) {
        const slot = rows.slots.add(new Slot(new InputSlot(i), type, ownedPassing, null, scope));
        inputs.append(slot);
        const place = rows.places.add(new Place(slot, new Run<Step, BodyPool>(0, 0), type));
        const release = f.releases.add(new Release(place, type, always, false, false));
        const rest = i === 18 && change === "leak" ? null : head;
        const fail = f.routes.add(new Route(new Raising(slot), rest, new CallerError(slot)));
        f.arrivals.append(new Context(null, null));
        head = f.actions.add(
            new Action(scope, new RunEnd(release), head, new Possible(fail), new Run<FlagChange, VerifiedPool>(0, 0)),
        );
    }
    if (change === "cycle") {
        const resume = new Id<Route>(f.routes.count());
        const waiting = f.waiting.add(new Waiting(new Id<OperationRow>(0), new Normal(), resume, null, null));
        start(f, new EnterBody(), new Route(new Normal(), null, new ResumeWaiting(waiting)));
    } else {
        start(f, new EnterBody(), new Route(new Normal(), head, new Caller(new Void())));
    }
    const args = rows.pool.run(inputs);
    const body = proofBody(move(rows), args, new Run<Slot, BodyPool>(0, 0), null, new Block(0, 0));
    const code = new Verified(move(body), move(f));
    let duties = new ReplayDuties(code, ordinaryForm, 0);
    for (let i: uint32 = 0; i < 40; i += 1) {
        duties.owner(new Id<Slot>(i), false, false);
    }
    return duties.replay(null, null);
}

export function shortening(change: string): boolean {
    let rows = proofRows();
    const scope = rows.scopes.add(new ScopeMark());
    const type = new Id<TypeRow>(0);
    const slot = rows.slots.add(new Slot(new InputSlot(0), type, ownedPassing, null, scope));
    const other = rows.slots.add(new Slot(new InputSlot(1), type, ownedPassing, null, scope));
    const value = rows.taken.add(slot);
    const call = new Call(null, new MachineTarget(new ListAction(listClear), type), rows.pool.single(value));
    const row = new OperationRow(new Origin(new Id<Node>(0), roleWritten), call);
    const id = proofOperation(rows, row);
    const second = proofOperation(rows, row);
    const root = rows.pool.single(id);
    const body = proofBody(
        move(rows),
        new Run<Slot, BodyPool>(0, 0),
        new Run<Slot, BodyPool>(0, 0),
        null,
        new Block(root.first, 1),
    );
    let f = new Facts(releaseFailureOnly);
    const live = change === "bounds" ? new Range(second) : new Range(id);
    const order = change === "order" ? reverseDeclaration : descendingIndex;
    const parts = f.parts.add(
        new RemainingParts(change === "source" ? other : slot, change === "whole" ? new Whole() : live, order),
    );
    const no = new Impossible(f.proofs.add(new NoSuchOutcome()));
    const action = f.actions.add(
        new Action(scope, new EndRemaining(parts), null, no, new Run<FlagChange, VerifiedPool>(0, 0)),
    );
    const code = new Verified(move(body), move(f));
    return validShortening(code, id, change === "missing" ? null : action);
}

// Type 0 is Owner | null. The yes edge for null owes no end of x.
// Replacing x after the comparison leaves the old boolean usable, but
// the answer no longer describes x.
class Alternatives implements ConditionFacts {
    completes(id: Id<OperationRow>): boolean {
        return true;
    }
    truth(constant: ConstantId): boolean | null {
        return null;
    }
    duty(type: TypeId): Duty {
        return type.position === 1 ? dutyNothing : dutyFinish;
    }
    armCount(type: TypeId): uint32 {
        return type.position === 0 ? 2 : 0;
    }
    arm(type: TypeId, position: uint32): TypeId {
        return new Id<TypeRow>(position + 1);
    }
}

export function tested(change: string): boolean {
    let rows = proofRows();
    const scope = rows.scopes.add(new ScopeMark());
    const type = new Id<TypeRow>(0);
    const x = rows.slots.add(new Slot(new InputSlot(0), type, ownedPassing, null, scope));
    const y = rows.slots.add(new Slot(new InputSlot(1), type, ownedPassing, null, scope));
    const answer = rows.slots.add(new Slot(temporarySlot, new Id<TypeRow>(3), ownedPassing, null, scope));
    const here = rows.places.add(new Place(x, new Run<Step, BodyPool>(0, 0), type));
    const there = rows.places.add(new Place(y, new Run<Step, BodyPool>(0, 0), type));
    const condition = rows.places.add(new Place(answer, new Run<Step, BodyPool>(0, 0), new Id<TypeRow>(3)));
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const arm = new Id<TypeRow>(change === "swapped arm" ? 2 : 1);
    const subject = change === "other subject" ? there : here;
    const matching = rows.pool.single(arm);
    const test = proofOperation(rows, new OperationRow(origin, new Test(answer, subject, matching, null, type)));
    let ops = new IdList<OperationRow>();
    ops.append(test);
    if (change === "old version") {
        ops.append(proofOperation(rows, new OperationRow(origin, new Write(here, y, null))));
    }
    const empty = new Block(0, 0);
    const choice = proofOperation(rows, new OperationRow(origin, new Choose(condition, empty, empty)));
    ops.append(choice);
    const root = rows.block(ops);
    let inputs = new IdList<Slot>();
    inputs.append(x);
    inputs.append(y);
    const args = rows.pool.run(inputs);
    const body = proofBody(move(rows), args, new Run<Slot, BodyPool>(0, 0), null, root);
    let f = new Facts(releaseFailureOnly);
    start(f, new EnterBody(), new Route(new Normal(), null, new Next(test)));
    for (let i: uint32 = 0; i < choice.position; i += 1) {
        let step = new IdList<Start>();
        const site: Site = i === 0 ? new Edge(test, wayCompleted) : new Replace(ops.at(i));
        step.append(start(f, site, new Route(new Normal(), null, new Next(ops.at(i + 1)))));
        observe(f, step);
    }
    const release = f.releases.add(new Release(here, type, always, false, false));
    const no = new Impossible(f.proofs.add(new NoSuchOutcome()));
    const last = f.actions.add(
        new Action(scope, new RunEnd(release), null, no, new Run<FlagChange, VerifiedPool>(0, 0)),
    );
    let arms = new IdList<Start>();
    arms.append(start(f, new Edge(choice, wayYes), new Route(new Normal(), null, new Caller(new Void()))));
    arms.append(start(f, new Edge(choice, wayNo), new Route(new Normal(), last, new Caller(new Void()))));
    observe(f, arms);
    const code = new Verified(move(body), move(f));
    let duties = new ReplayDuties(code, ordinaryForm, 0);
    duties.owner(x, false, false);
    const facts = new Alternatives();
    return duties.replay(facts, checkedConditions(code, facts));
}

function transfer(f: mut<Facts>, op: Id<OperationRow>, at: Id<Start>, slot: Id<Slot>, put: boolean): void {
    const details = new UseDetails(
        new None(),
        ownedPassing,
        new Run<Support, VerifiedPool>(0, 0),
        new Run<Start, VerifiedPool>(0, 0),
    );
    const use = f.uses.add(new Use(op, 0, put ? usePut : useTake, slot, details));
    f.operations.append(
        new OperationFacts(
            new Outcome(true, false, true),
            f.pool.single(at),
            new Run<LivePlace, VerifiedPool>(0, 0),
            new Run<Waiting, VerifiedPool>(0, 0),
            f.pool.single(use),
        ),
    );
}

// class Pair { a: Part; b: Part; constructor(x: owned<Part>) { this.a = move(x); throw ...; } }
export function partial(change: string): boolean {
    let rows = proofRows();
    const scope = rows.scopes.add(new ScopeMark());
    const pair = new Id<TypeRow>(0);
    const part = new Id<TypeRow>(1);
    const x = rows.slots.add(new Slot(new InputSlot(0), part, ownedPassing, null, scope));
    const self = rows.slots.add(new Slot(temporarySlot, pair, ownedPassing, null, scope));
    const root = rows.places.add(new Place(self, new Run<Step, BodyPool>(0, 0), pair));
    const first = rows.steps.add(new FieldStep(0, part));
    const second = rows.steps.add(new FieldStep(1, part));
    const a = rows.places.add(new Place(self, rows.pool.single(first), part));
    const b = rows.places.add(new Place(self, rows.pool.single(second), part));
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const begin = proofOperation(rows, new OperationRow(origin, new Begin(self, pair)));
    const write = proofOperation(rows, new OperationRow(origin, new Write(a, x, null)));
    let ops = new IdList<OperationRow>();
    ops.append(begin);
    ops.append(write);
    const block = rows.block(ops);
    const args = rows.pool.single(x);
    const body = proofBody(move(rows), args, new Run<Slot, BodyPool>(0, 0), null, block);
    let f = new Facts(releaseFailureOnly);
    start(f, new EnterBody(), new Route(new Normal(), null, new Next(begin)));
    const fill = start(f, new Edge(begin, wayCompleted), new Route(new Normal(), null, new Next(write)));
    transfer(f, begin, fill, self, true);
    const place = change === "whole" ? root : change === "wrong field" ? b : a;
    const release = f.releases.add(new Release(place, change === "whole" ? pair : part, always, false, false));
    const no = new Impossible(f.proofs.add(new NoSuchOutcome()));
    const cuts = new Run<FlagChange, VerifiedPool>(0, 0);
    const duplicate = change === "twice" ? f.actions.add(new Action(scope, new RunEnd(release), null, no, cuts)) : null;
    const end =
        change === "missing" ? null : f.actions.add(new Action(scope, new RunEnd(release), duplicate, no, cuts));
    const store = f.actions.add(new Action(scope, new Install(write, x, a), end, no, cuts));
    const held = start(f, new Replace(write), new Route(new Raising(x), store, new CallerError(x)));
    transfer(f, write, held, x, false);
    const code = new Verified(move(body), move(f));
    let duties = new ReplayDuties(code, constructorForm(self), 2);
    duties.owner(x, false, false);
    duties.owner(self, false, false);
    duties.field(0, true);
    duties.field(1, true);
    return duties.replay(null, null);
}

function replacements(f: mut<Facts>, change: string): Id<Action> {
    const a = new Id<Place>(0);
    const x = new Id<Slot>(0);
    const y = new Id<Slot>(1);
    const part = new Id<TypeRow>(1);
    const scope = rootScope();
    const flag = new Id<Flag>(0);
    const final = f.releases.add(new Release(a, part, new ByFlag(flag), false, false));
    const old = f.releases.add(new Release(a, part, always, true, false));
    const no = new Impossible(f.proofs.add(new NoSuchOutcome()));
    const empty = new Run<FlagChange, VerifiedPool>(0, 0);
    const clear = f.pool.single(f.changes.add(new FlagChange(new Id<Action>(0), null, flag, false)));
    const end = f.actions.add(new Action(scope, new RunEnd(final), null, no, clear));
    const place = f.actions.add(new Action(scope, new Install(new Id<OperationRow>(2), y, a), end, no, empty));
    const failed = new Possible(f.routes.add(new Route(new Raising(y), place, new CallerError(y))));
    f.arrivals.append(new Context(null, null));
    const cut =
        change !== "early clear"
            ? empty
            : f.pool.single(f.changes.add(new FlagChange(new Id<Action>(2), null, flag, false)));
    f.actions.add(new Action(scope, new RunEnd(old), place, failed, cut));
    const set =
        change === "missing fill"
            ? empty
            : f.pool.single(f.changes.add(new FlagChange(new Id<Action>(3), null, flag, true)));
    const initial = f.actions.add(new Action(scope, new Install(new Id<OperationRow>(1), x, a), null, no, set));
    f.flags.add(new Flag(scope, false, new Run<FlagChange, VerifiedPool>(0, f.changes.count())));
    return initial;
}

// The old end can fail. Both paths install before cleaning the partial receiver.
export function replacement(change: string): boolean {
    let rows = proofRows();
    const scope = rows.scopes.add(new ScopeMark());
    const type = new Id<TypeRow>(0);
    const part = new Id<TypeRow>(1);
    const x = rows.slots.add(new Slot(new InputSlot(0), part, ownedPassing, null, scope));
    const y = rows.slots.add(new Slot(new InputSlot(1), part, ownedPassing, null, scope));
    const self = rows.slots.add(new Slot(temporarySlot, type, ownedPassing, null, scope));
    const field = rows.steps.add(new FieldStep(0, part));
    const a = rows.places.add(new Place(self, rows.pool.single(field), part));
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const begin = proofOperation(rows, new OperationRow(origin, new Begin(self, type)));
    const first = proofOperation(rows, new OperationRow(origin, new Write(a, x, null)));
    const second = proofOperation(rows, new OperationRow(origin, new Write(a, y, null)));
    let ops = new IdList<OperationRow>();
    ops.append(begin);
    ops.append(first);
    ops.append(second);
    const block = rows.block(ops);
    let inputs = new IdList<Slot>();
    inputs.append(x);
    inputs.append(y);
    const args = rows.pool.run(inputs);
    const body = proofBody(move(rows), args, new Run<Slot, BodyPool>(0, 0), null, block);
    let f = new Facts(releaseFailureOnly);
    start(f, new EnterBody(), new Route(new Normal(), null, new Next(begin)));
    const fill = start(f, new Edge(begin, wayCompleted), new Route(new Normal(), null, new Next(first)));
    transfer(f, begin, fill, self, true);
    const initial = replacements(f, change);
    const one = start(f, new Replace(first), new Route(new Normal(), initial, new Next(second)));
    transfer(f, first, one, x, false);
    const two = start(
        f,
        new Replace(second),
        new Route(new Raising(y), new Id<Action>(change === "missing end" ? 1 : 2), new CallerError(y)),
    );
    transfer(f, second, two, y, false);
    const code = new Verified(move(body), move(f));
    let duties = new ReplayDuties(code, constructorForm(self), 2);
    duties.owner(x, false, false);
    duties.owner(y, false, false);
    duties.owner(self, false, false);
    duties.field(0, true);
    duties.field(1, true);
    return duties.replay(null, null);
}

// Arrival pairs a,b or b,c or c,a. In each ordered pair the second
// occupant ends first. A failure of its end must still visit the first.
function round(f: mut<Facts>, after: Id<Action> | null, change: string, fails: boolean): Id<Action> {
    const no = new Impossible(f.proofs.add(new NoSuchOutcome()));
    const empty = new Run<FlagChange, VerifiedPool>(0, 0);
    let next: Id<Action> | null = null;
    for (let k: uint32 = 3; k !== 0; k -= 1) {
        const i = k - 1;
        const field = new Id<Flag>(i);
        const rival = new Id<Flag>(k % 3);
        const place = new Id<Place>(change === "wrong field" ? k % 3 : i);
        const step = f.releases.add(new Release(place, new Id<TypeRow>(0), always, false, false));
        const at = new Id<Action>(f.actions.count());
        const clear = new FlagChange(at, null, change === "wrong clear" ? rival : field, false);
        const changes = f.pool.single(f.changes.add(clear));
        const error = new Id<Slot>(0);
        const rest = change === "short failure" ? null : after;
        const route = new Route(new Raising(error), rest, new CallerError(error));
        const failure: Answer = fails ? new Possible(f.routes.add(route)) : no;
        const end = f.actions.add(new Action(rootScope(), new RunEnd(step), null, failure, changes));
        const test = f.actions.add(new Action(rootScope(), new Select(rival, next, end), null, no, empty));
        next = f.actions.add(new Action(rootScope(), new Select(field, test, next), i === 0 ? after : null, no, empty));
    }
    if (next === null) {
        throw new Error("Empty fixture");
    }
    return next;
}

export function rounds(change: string): boolean {
    let rows = proofRows();
    let f = new Facts(releaseFailureOnly);
    const scope = rows.scopes.add(new ScopeMark());
    const self = rows.slots.add(new Slot(temporarySlot, new Id<TypeRow>(1), ownedPassing, null, scope));
    const no = new Impossible(f.proofs.add(new NoSuchOutcome()));
    const part = new Id<TypeRow>(0);
    for (let i: uint32 = 0; i < 3; i += 1) {
        const field = rows.steps.add(new FieldStep(i, part));
        const place = rows.places.add(new Place(self, rows.pool.single(field), part));
        const flag = f.flags.add(new Flag(scope, false, new Run<FlagChange, VerifiedPool>(0, 0)));
        const at = new Id<Action>(f.actions.count());
        const cuts = f.pool.single(f.changes.add(new FlagChange(at, null, flag, true)));
        const install = new Install(new Id<OperationRow>(i), self, place);
        f.actions.add(new Action(scope, install, null, no, cuts));
    }
    const last = round(f, null, "valid", false);
    const second = round(f, last, "valid", false);
    const extra = change === "twice" ? round(f, second, "valid", false) : second;
    const first = round(f, change === "left out" ? last : extra, change, true);
    const body = proofBody(
        move(rows),
        new Run<Slot, BodyPool>(0, 0),
        new Run<Slot, BodyPool>(0, 0),
        null,
        new Block(0, 0),
    );
    const code = new Verified(move(body), move(f));
    let states = new Occupants(code, 4, self);
    states.initial(code, zeros(4));
    let plan = new Rounds();
    return plan.check(code, states, first);
}
