import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { PairIndex } from "../../../src/base/identity/pair-index.js";
import { Body, BodyRows } from "../../../src/core/bodies/body.js";
import { Edge, wayFailed } from "../../../src/core/bodies/edge.js";
import { Action, always, type FlagChange, Install, type LivePlace, Occupied, Release, RemainingParts, reverseDeclaration, RunEnd,
    Whole, CallerError, Completed, type Destination, EnterBody, FailedEnd, First, Impossible, Possible, Replace, Route, type Site,
    Start, type Waiting } from "../../../src/core/bodies/release.js";
import { Facts, OperationFacts, Outcome, type Use, Verified, writtenFailurePossible } from "../../../src/core/bodies/verified.js";
import { Normal, NoSuchOutcome, Raising, type Reason } from "../../../src/core/bodies/ways.js";
import { loopBody } from "../../../src/core/bodies/walk.js";
import { below, Bound, through } from "../../../src/core/operations/compute.js";
import { Advance, Entry, Loop, Scalar as Character } from "../../../src/core/operations/control.js";
import { OperationRow } from "../../../src/core/operations/operation.js";
import { Write } from "../../../src/core/operations/transfer.js";
import { Block } from "../../../src/core/storage/block.js";
import { type Constant, ScalarConstant } from "../../../src/core/storage/constant.js";
import type { InstanceKey } from "../../../src/core/storage/key.js";
import { LoopMark, rootScope, ScopeMark } from "../../../src/core/storage/marks.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import { Place, type Step } from "../../../src/core/storage/place.js";
import { Run } from "../../../src/core/storage/run.js";
import { InputSlot, localSlot, Slot } from "../../../src/core/storage/slot.js";
import { request } from "../../../src/evaluate/control/call.js";
import { run } from "../../../src/evaluate/control/run.js";
import { compute } from "../../../src/evaluate/operations/compute.js";
import { advance } from "../../../src/evaluate/operations/parts.js";
import { Account } from "../../../src/evaluate/state/account.js";
import { InLoop } from "../../../src/evaluate/state/activity.js";
import { give, slotCell } from "../../../src/evaluate/state/location.js";
import { Machine } from "../../../src/evaluate/state/machine.js";
import { Escaped, Prohibited } from "../../../src/evaluate/state/outcome.js";
import { CellPlace, type ObjectMark, emptyCell, EntryValue, plainCell, TextValue } from "../../../src/evaluate/state/value.js";
import { domainUInt32 } from "../../../src/names/declarations/standard.js";
import { NumericBits } from "../../../src/platform/bits.js";
import { is, move, type mut, type uint32 } from "../../../src/platform/core.js";
import { Evaluation } from "../../../src/program/evaluation/evaluation.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { kindUInt32 } from "../../../src/types/domains/domains.js";
import { faultBounds } from "../../../src/types/domains/operators.js";
import { Scalar } from "../../../src/types/domains/value.js";
import { Types } from "../../../src/types/formation/formation.js";
import { ownedPassing, readPassing } from "../../../src/types/rows/type-rows.js";
import { addRun, ticketProgram, ticketRows, TicketTypes } from "../../program/ownership/ticket.tsonic.js";

function slot(n: uint32): Id<Slot> { return new Id<Slot>(n); }
function number(n: uint32): Scalar { return Scalar.number(domainUInt32, new NumericBits(0, 0, 0, n)); }

// Ticket enters the loop and its guard, then stops at the external call to more.
export function ticketGuard(): boolean {
    const program = ticketProgram();
    const ready = new PairIndex();
    const source = new Evaluation(program.rows, program.types, new Id<InstanceKey>(0), false, ready);
    let machine = new Machine();
    let account = new Account(100, 4, 10000);
    const result = run(machine, source, account);
    const id = machine.current;
    return is<Prohibited>(result) && id !== null && id.position === 4;
}

function route(f: mut<Facts>, site: Site, reason: Reason, action: Id<Action> | null, to: Destination): Id<Start> {
    const target = f.routes.add(new Route(reason, action, to));
    const start = f.starts.add(new Start(site, null, null));
    f.answers.append(new Possible(target));
    return start;
}

// The old owner's hook fails. Its failure route installs the staged value and escapes.
// Taking the completed edge of Write here would ask for an absent answer.
function replace(f: mut<Facts>, t: TicketTypes, boundary: mut<IdList<Start>>): Id<Start> {
    const at = new Id<OperationRow>(0);
    const place = new Id<Place>(0);
    const impossible = new Impossible(f.proofs.add(new NoSuchOutcome()));
    const changes = new Run<FlagChange>(0, 0);
    const install = f.actions.add(new Action(rootScope(), new Install(at, slot(1), place), null, impossible, changes));
    const reason = new Raising(slot(2));
    const failure = route(f, new FailedEnd(new Id<Action>(1)), reason, install, new CallerError(slot(2)));
    boundary.append(failure);
    f.replaced.append(null);
    const ending = f.releases.add(new Release(place, t.ticket, always, false));
    const onError = f.answers.at(failure);
    const action = f.actions.add(new Action(rootScope(), new RunEnd(ending), install, onError, changes));
    const parts = f.parts.add(new RemainingParts(slot(0), new Whole(), reverseDeclaration));
    const occupied = f.replacements.add(new Occupied(parts));
    f.replaced.append(occupied);
    return route(f, new Replace(at), new Normal(), action, new Completed(at));
}

function checked(t: TicketTypes, hook: boolean): Verified {
    let rows = new BodyRows();
    const root = rows.scopes.add(new ScopeMark());
    const input = rows.slots.add(new Slot(new InputSlot(0), t.ticket, hook ? readPassing : ownedPassing, null, root));
    rows.slots.add(new Slot(localSlot, t.ticket, ownedPassing, null, root));
    rows.slots.add(new Slot(localSlot, t.error, ownedPassing, null, root));
    const place = rows.places.add(new Place(input, new Run<Step>(0, 0), t.ticket));
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const n = new Id<Constant>(0);
    const test = new Bound(n, n, below, true, false);
    const write = new Write(place, slot(1), null);
    const op = rows.operations.add(new OperationRow(origin, hook ? test : write));
    const block = rows.pool.single(op);
    const inputs = rows.pool.single(input);
    let body = new Body(move(rows), inputs, new Run<Slot>(0, 0), null, new Block(block.first, 1));
    body.error = slot(2);
    let f = new Facts(writtenFailurePossible);
    const first = f.blocks.add(body.root);
    let boundary = new IdList<Start>();
    boundary.append(route(f, new EnterBody(), new Normal(), null, new First(first)));
    f.replaced.append(null);
    const start = hook ? route(f, new Edge(op, wayFailed), new Raising(slot(2)), null, new CallerError(slot(2)))
        : replace(f, t, boundary);
    const starts = f.pool.single(start);
    const edges = f.pool.run(boundary);
    f.boundaries.append(edges);
    f.operations.append(new OperationFacts(new Outcome(true, hook, !hook), starts,
        new Run<LivePlace>(0, 0), new Run<Waiting>(0, 0), new Run<Use>(0, 0)));
    return new Verified(move(body), move(f));
}

export function failedReplacement(): boolean {
    let types = new Types();
    const t = new TicketTypes(types);
    const index = types.primitive(kindUInt32);
    let rows = ticketRows(types, t, new Id<InstanceKey>(1));
    rows.constants.add(new ScalarConstant(index, number(1)));
    addRun(types, t, rows, checked(t, false));
    addRun(types, t, rows, checked(t, true));
    const ready = new PairIndex();
    const source = new Evaluation(rows, types, new Id<InstanceKey>(0), false, ready);
    let machine = new Machine();
    let account = new Account(100, 4, 10000);
    request(machine, source, account);
    const old = machine.memory.make(0);
    const next = machine.memory.make(0);
    give(machine, slot(0), plainCell(old));
    give(machine, slot(1), plainCell(next));
    const result = run(machine, source, account);
    const code = source.request();
    const now = slotCell(machine, code, slot(0)).value;
    const used = slotCell(machine, code, slot(1)).value;
    if (!is<Escaped>(result) || result.fault.label !== faultBounds.label || used !== null) return false;
    if (!is<Id<ObjectMark>>(now)) return false;
    return now.position === next.position;
}

function iteration(machine: mut<Machine>): void {
    const empty = new Block(0, 0);
    machine.push(new InLoop(new Loop(new Id<LoopMark>(0), empty, empty), loopBody, 0));
}

export function entryGaps(): boolean {
    const p = ticketProgram();
    const ready = new PairIndex();
    const source = new Evaluation(p.rows, p.types, new Id<InstanceKey>(0), false, ready);
    let account = new Account(100, 4, 10000);
    let machine = new Machine();
    request(machine, source, account);
    iteration(machine);
    const map = machine.memory.book();
    machine.memory.push(map, emptyCell);
    machine.memory.push(map, plainCell(number(42)));
    machine.memory.push(map, emptyCell);
    machine.memory.push(map, plainCell(number(7)));
    machine.memory.push(map, emptyCell);
    give(machine, slot(0), plainCell(map));
    const slots = machine.frame().slots;
    give(machine, slot(1), plainCell(new CellPlace(slots, 0)));
    const step = new Advance(slot(1), new Entry(slot(2)), new Block(0, 0));
    const code = source.request();
    for (let i: uint32 = 1; i < 5; i += 2) {
        if (!advance(machine, source, account, code, step)) return false;
        const value = slotCell(machine, code, slot(2)).value;
        if (!is<EntryValue>(value)) return false;
        const position = value.position;
        if (position === null || position !== i) return false;
    }
    return !advance(machine, source, account, code, step);
}

export function scalarPositions(): boolean {
    const p = ticketProgram();
    const ready = new PairIndex();
    const source = new Evaluation(p.rows, p.types, new Id<InstanceKey>(0), false, ready);
    let account = new Account(100, 4, 10000);
    let machine = new Machine();
    request(machine, source, account);
    iteration(machine);
    give(machine, slot(0), plainCell(new TextValue("A😀é")));
    const slots = machine.frame().slots;
    give(machine, slot(1), plainCell(new CellPlace(slots, 0)));
    const step = new Advance(slot(1), new Character(slot(2)), new Block(0, 0));
    const code = source.request();
    for (let i: uint32 = 0; i < 3; i += 1) {
        if (!advance(machine, source, account, code, step)) return false;
        const value = slotCell(machine, code, slot(2)).value;
        const expected: uint32 = i === 0 ? 65 : i === 1 ? 128512 : 233;
        if (!is<Scalar>(value) || value.bits.word3 !== expected) return false;
    }
    return !advance(machine, source, account, code, step);
}

export function insertion(): boolean {
    let types = new Types();
    const t = new TicketTypes(types);
    const index = types.primitive(kindUInt32);
    let rows = ticketRows(types, t, null);
    const n = rows.constants.add(new ScalarConstant(index, number(3)));
    addRun(types, t, rows, checked(t, false));
    const ready = new PairIndex();
    const source = new Evaluation(rows, types, new Id<InstanceKey>(0), false, ready);
    let machine = new Machine();
    const code = source.request();
    const yes = compute(machine, source, code, new Bound(n, n, through, true, false));
    const no = compute(machine, source, code, new Bound(n, n, below, true, false));
    return yes === null && no !== null && no.label === faultBounds.label;
}
