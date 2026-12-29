import { proofRows, proofOperation, proofBody } from "../lowering/proof.tsonic.js";
import { Id } from "../../src/base/identity/id.js";
import { type List, rowAt, rowCount } from "../../src/platform/list.js";
import { type TypeRow, type TypeId } from "../../src/types/rows/type-rows.js";
import { Uint32Vector, zeros } from "../../src/base/identity/uint32-vector.js";
import { orderedUses, orderedActionUses, type OperandUse } from "../../src/core/bodies/uses.js";
import { Normal, ResolvedEffect } from "../../src/core/bodies/ways.js";
import { base } from "../../src/program/reads/slot-access.js";
import { IdList } from "../../src/base/identity/list.js";
import { Arena } from "../../src/base/identity/arena.js";
import { Block } from "../../src/core/storage/block.js";
import { BodyRows } from "../../src/core/bodies/body.js";
import { Call } from "../../src/core/operations/call.js";
import type { InstanceKey } from "../../src/core/storage/key.js";
import { below, Bound, Compare, Not, Test } from "../../src/core/operations/compute.js";
import { compareText, relationEqual } from "../../src/types/domains/operators.js";
import { Advance, Await, Choose, Leave, ReturnExit, Produce, Scope } from "../../src/core/operations/control.js";
import { ElementUses } from "../../src/core/bodies/element-uses.js";
import { ScopeMark } from "../../src/core/storage/marks.js";
import { type Operation, OperationRow } from "../../src/core/operations/operation.js";
import { Origin, roleImplicitCopy, roleWritten } from "../../src/core/storage/origin.js";
import { ElementStep, FieldStep, Place, type Step, type Taken, TargetStep } from "../../src/core/storage/place.js";
import {
    Start,
    Replace,
    Route,
    Completed,
    Possible,
    type Waiting,
    Impossible,
    Action,
    always,
    Occupied,
    RemainingParts,
    reverseDeclaration,
    Whole,
    type FlagChange,
    type LivePlace,
    Release,
    RunEnd,
    type Support,
} from "../../src/core/bodies/release.js";
import { Run, type BodyPool, type VerifiedPool } from "../../src/core/storage/run.js";
import { localSlot, resultSlot, Slot, temporarySlot } from "../../src/core/storage/slot.js";
import { Borrow, Copy, Pin, Unpin, Write } from "../../src/core/operations/transfer.js";
import {
    Facts,
    neverFails,
    OperationFacts,
    Outcome,
    Use,
    UseDetails,
    Verified,
} from "../../src/core/bodies/verified.js";
import { move, type mut, type owned, type uint32 } from "../../src/platform/core.js";
import { late, nesting, ordered, Site } from "../../src/program/reads/nesting.js";
import type { Node } from "../../src/syntax/nodes/node.js";
import { mutablePassing, ownedPassing, readPassing } from "../../src/types/rows/type-rows.js";

// Writes the body of a function from plain numbers. Lists are gathered first and taken by the next row that needs them.
export class Writer {
    rows: BodyRows;
    facts: Facts;
    hooks: Uint32Vector;
    steps: IdList<Step>;
    taken: IdList<Taken>;
    operations: IdList<OperationRow>;
    blocks: Arena<Block>;

    constructor() {
        this.rows = proofRows();
        this.facts = new Facts(neverFails);
        this.hooks = new Uint32Vector(0xffff_ffff);
        this.rows.scopes.add(new ScopeMark());
        this.steps = new IdList<Step>();
        this.taken = new IdList<Taken>();
        this.operations = new IdList<OperationRow>();
        this.blocks = new Arena<Block>();
    }
}

function type(): TypeId {
    return new Id<TypeRow>(0);
}
// A `@reference` class.
function handle(): TypeId {
    return new Id<TypeRow>(1);
}
function slotAt(position: uint32): Id<Slot> {
    return new Id<Slot>(position);
}
function placeAt(position: uint32): Id<Place> {
    return new Id<Place>(position);
}

function blockAt(writer: Writer, position: uint32): Block {
    return writer.blocks.at(new Id<Block>(position));
}

function add(writer: mut<Writer>, operation: Operation, hook: boolean): uint32 {
    writer.hooks.append(hook ? 1 : 0);
    return proofOperation(writer.rows, new OperationRow(new Origin(new Id<Node>(0), roleWritten), operation)).position;
}

export function createWriter(): Writer {
    return new Writer();
}

export function slot(writer: mut<Writer>, temporary: boolean, loan: boolean): uint32 {
    const row = new Slot(
        temporary ? temporarySlot : localSlot,
        type(),
        loan ? mutablePassing : ownedPassing,
        null,
        new Id<ScopeMark>(0),
    );
    return writer.rows.slots.add(row).position;
}

export function handleSlot(writer: mut<Writer>, temporary: boolean): uint32 {
    return writer.rows.slots.add(
        new Slot(temporary ? temporarySlot : localSlot, handle(), ownedPassing, null, new Id<ScopeMark>(0)),
    ).position;
}

export function field(writer: mut<Writer>): void {
    writer.steps.append(writer.rows.steps.add(new FieldStep(0, type())));
}
export function target(writer: mut<Writer>): void {
    writer.steps.append(writer.rows.steps.add(new TargetStep(type())));
}
export function element(writer: mut<Writer>, index: uint32): void {
    writer.steps.append(writer.rows.steps.add(new ElementStep(slotAt(index), type(), null)));
}

export function place(writer: mut<Writer>, root: uint32): uint32 {
    const steps = writer.rows.pool.run(writer.steps);
    writer.steps.clear();
    return writer.rows.places.add(new Place(slotAt(root), steps, type())).position;
}

export function take(writer: mut<Writer>, value: uint32): void {
    writer.taken.append(writer.rows.taken.add(slotAt(value)));
}

export function copy(writer: mut<Writer>, result: uint32, source: uint32): uint32 {
    return add(writer, new Copy(slotAt(result), placeAt(source)), false);
}

export function lend(writer: mut<Writer>, result: uint32, source: uint32, changes: boolean): uint32 {
    const view = writer.rows.places.at(placeAt(source)).type;
    return add(
        writer,
        new Borrow(slotAt(result), placeAt(source), changes ? mutablePassing : readPassing, view),
        false,
    );
}

export function write(writer: mut<Writer>, destination: uint32, value: uint32, hook: boolean): uint32 {
    return add(writer, new Write(placeAt(destination), slotAt(value), null), hook);
}

export function compare(writer: mut<Writer>, result: uint32, left: uint32, right: uint32): uint32 {
    return add(writer, new Compare(slotAt(result), relationEqual, compareText, placeAt(left), placeAt(right)), false);
}

export function bound(writer: mut<Writer>, index: uint32, length: uint32): uint32 {
    return add(writer, new Bound(placeAt(index), placeAt(length), below, true, false), false);
}

export function call(writer: mut<Writer>, result: uint32): uint32 {
    const inputs = writer.rows.pool.run(writer.taken);
    writer.taken.clear();
    return add(writer, new Call(slotAt(result), new Id<InstanceKey>(0), inputs), false);
}

export function wait(writer: mut<Writer>, result: uint32, task: uint32): uint32 {
    return add(writer, new Await(slotAt(result), slotAt(task)), false);
}

// Its block has nothing to do.
export function advance(writer: mut<Writer>, result: uint32, sequence: uint32): uint32 {
    return add(writer, new Advance(slotAt(sequence), new Produce(slotAt(result), false), new Block(0, 0)), false);
}

export function pin(writer: mut<Writer>, result: uint32, held: uint32): uint32 {
    return add(writer, new Pin(slotAt(result), placeAt(held)), false);
}

export function unpin(writer: mut<Writer>, held: uint32): uint32 {
    return add(writer, new Unpin(slotAt(held)), false);
}

export function choose(writer: mut<Writer>, test: uint32, yes: uint32, no: uint32): uint32 {
    const operation = new Choose(placeAt(test), blockAt(writer, yes), blockAt(writer, no));
    return add(writer, operation, false);
}

// With `plain` the end of the scope has one release.
export function scope(writer: mut<Writer>, body: uint32, plain: boolean | null): uint32 {
    const mark = writer.rows.scopes.add(new ScopeMark());
    if (plain !== null) {
        action(writer.facts, mark, placeAt(0), plain);
    }
    const operation = new Scope(mark, blockAt(writer, body));
    return add(writer, operation, false);
}

export function append(writer: mut<Writer>, operation: uint32): void {
    writer.operations.append(new Id<OperationRow>(operation));
}

export function block(writer: mut<Writer>): uint32 {
    const row = writer.rows.block(writer.operations);
    writer.operations.clear();
    return writer.blocks.add(row).position;
}

function action(facts: mut<Facts>, mark: Id<ScopeMark>, place: Id<Place>, plain: boolean): void {
    const step = facts.releases.add(new Release(place, type(), always, plain));
    const never = new Impossible(facts.proofs.add(new ResolvedEffect()));
    facts.actions.add(new Action(mark, new RunEnd(step), null, never, new Run<FlagChange, VerifiedPool>(0, 0)));
}

export function release(writer: mut<Writer>, owner: uint32, plain: boolean): void {
    action(writer.facts, new Id<ScopeMark>(0), placeAt(owner), plain);
}

function operands(
    facts: mut<Facts>,
    at: Id<OperationRow> | Id<Action>,
    rows: List<OperandUse>,
): Run<Use, VerifiedPool> {
    let ids = new IdList<Use>();
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const input = rowAt(rows, i);
        const details = new UseDetails(
            input.recipient,
            input.access,
            new Run<Support, VerifiedPool>(0, 0),
            new Run<Start, VerifiedPool>(0, 0),
        );
        ids.append(facts.uses.add(new Use(at, i, input.action, input.subject, details)));
    }
    return facts.pool.run(ids);
}

function code(writer: owned<Writer>, root: uint32): Verified {
    const block = blockAt(writer, root);
    const noRows = new BodyRows(writer.rows.owner);
    const noFacts = new Facts(neverFails);
    const rows = move(writer.rows);
    writer.rows = move(noRows);
    let facts = move(writer.facts);
    writer.facts = move(noFacts);
    const body = proofBody(move(rows), new Run<Slot, BodyPool>(0, 0), new Run<Slot, BodyPool>(0, 0), null, block);
    for (let i: uint32 = 0; i < body.rows.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        const uses = operands(facts, id, orderedUses(body, id));
        let starts = new Run<Start, VerifiedPool>(0, 0);
        if (writer.hooks.at(i) !== 0) {
            starts = replacement(facts, id);
        }
        const result = new Outcome(true, false, true);
        facts.operations.append(
            new OperationFacts(
                result,
                starts,
                new Run<LivePlace, VerifiedPool>(0, 0),
                new Run<Waiting, VerifiedPool>(0, 0),
                uses,
            ),
        );
    }
    for (let j: uint32 = 0; j < facts.actions.count(); j += 1) {
        const id = new Id<Action>(j);
        const ordered = orderedActionUses(body, facts, id);
        const uses = operands(facts, id, ordered);
        facts.actionUses.append(uses);
    }
    return new Verified(move(body), move(facts));
}

function replacement(facts: mut<Facts>, id: Id<OperationRow>): Run<Start, VerifiedPool> {
    // An excluded context has no replacement. Keep it first to test that the
    // reader still checks every possible context of this Write.
    let starts = new IdList<Start>();
    starts.append(facts.starts.add(new Start(new Replace(id), null, null)));
    facts.answers.append(new Impossible(facts.proofs.add(new ResolvedEffect())));
    facts.replaced.append(null);
    starts.append(facts.starts.add(new Start(new Replace(id), null, null)));
    const route = facts.routes.add(new Route(new Normal(), null, new Completed(id)));
    facts.answers.append(new Possible(route));
    const part = facts.parts.add(new RemainingParts(slotAt(0), new Whole(), reverseDeclaration));
    const old = facts.replacements.add(new Occupied(part));
    facts.replaced.append(old);
    return facts.pool.run(starts);
}

// The interpreter compares by storage. Resolve every actual use by its site
// first, then collect the slots whose sole read moved the producer.
export function analyse(writer: owned<Writer>, root: uint32, delayed: boolean): Uint32Vector {
    const checked = code(move(writer), root);
    const decisions = nesting(checked, delayed ? late : ordered);
    let result = zeros(checked.body.rows.slots.count());
    for (let i: uint32 = 0; i < checked.body.rows.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        const uses = checked.uses(id);
        for (let j: uint32 = 0; j < uses.count; j += 1) {
            const use = checked.use(checked.at(uses, j));
            const slot = base(checked.body, use.subject);
            const answer = decisions.at(new Site(id, use.order));
            if (answer !== null && answer.here && slot !== null) {
                result.replace(slot.position, 1);
            }
        }
    }
    return move(result);
}

export function nests(answers: Uint32Vector, temporary: uint32): boolean {
    return answers.at(temporary) !== 0;
}

export function indexed(writer: mut<Writer>, index: uint32, check: uint32 | null): void {
    writer.steps.append(writer.rows.steps.add(new ElementStep(slotAt(index), type(), check)));
}

export function checked(
    writer: mut<Writer>,
    index: uint32,
    length: uint32,
    fails: boolean,
    acknowledged: boolean,
): uint32 {
    return add(writer, new Bound(placeAt(index), placeAt(length), below, fails, acknowledged), false);
}

export function failureExit(writer: mut<Writer>, owner: uint32, _check: uint32): void {
    const mark = writer.rows.scopes.add(new ScopeMark());
    action(writer.facts, mark, placeAt(owner), false);
}

export function following(writer: owned<Writer>, root: uint32, position: uint32, test: boolean): uint32 | null {
    const verified = code(move(writer), root);
    const uses = new ElementUses(verified);
    const id = uses.following(verified, verified.body.root, position, test);
    return id === null ? null : id.position;
}

function implicit(writer: mut<Writer>, to: uint32, source: uint32): uint32 {
    const origin = new Origin(new Id<Node>(0), roleImplicitCopy);
    writer.hooks.append(0);
    return proofOperation(writer.rows, new OperationRow(origin, new Copy(slotAt(to), placeAt(source)))).position;
}

export function observation(explicit: boolean, change: boolean, borrowInput: boolean): boolean {
    let w = new Writer();
    const x = slot(w, false, false);
    const copySlot = slot(w, true, false);
    const temp = slot(w, true, false);
    const out = slot(w, true, false);
    const source = place(w, x);
    const stored = place(w, copySlot);
    const first = explicit ? copy(w, copySlot, source) : implicit(w, copySlot, source);
    append(w, first);
    if (change) {
        const called = call(w, temp);
        append(w, called);
        const changed = write(w, source, temp, false);
        append(w, changed);
    }
    let target: uint32;
    if (borrowInput) {
        const loan = w.rows.slots.add(new Slot(temporarySlot, type(), readPassing, null, new Id<ScopeMark>(0)));
        const access = lend(w, loan.position, stored, false);
        append(w, access);
        take(w, loan.position);
        target = call(w, out);
    } else {
        target = compare(w, out, stored, source);
    }
    append(w, target);
    const root = block(w);
    const checked = code(move(w), root);
    const choices = nesting(checked, late);
    const result = choices.at(new Site(new Id<OperationRow>(target), 0));
    if (result === null) {
        return false;
    }
    const original = result.original;
    if (original === null || original.copy.position !== first || original.place.position !== source) {
        return false;
    }
    if (!borrowInput) {
        return original.via.count === 0;
    }
    return original.via.count === 1 && choices.via(original.via, 0).position + 1 === target;
}

export function deadTest(reversed: boolean): boolean {
    let w = new Writer();
    const input = slot(w, false, false);
    const first = slot(w, true, false);
    const second = slot(w, true, false);
    const subject = place(w, input);
    const tested = place(w, first);
    const test = new Test(slotAt(first), placeAt(subject), new Run<TypeRow, BodyPool>(0, 0), null, type());
    const invert = new Not(slotAt(second), placeAt(tested));
    const one = reversed ? add(w, invert, false) : add(w, test, false);
    const two = reversed ? add(w, test, false) : add(w, invert, false);
    const a = reversed ? two : one;
    const b = reversed ? one : two;
    append(w, a);
    append(w, b);
    const root = block(w);
    const checked = code(move(w), root);
    const choices = nesting(checked, ordered);
    return choices.spares(new Id<OperationRow>(a)) && choices.spares(new Id<OperationRow>(b));
}

export function returnHandoff(): boolean {
    let w = new Writer();
    const result = w.rows.slots.add(new Slot(resultSlot, type(), ownedPassing, null, new Id<ScopeMark>(0)));
    const maker = call(w, result.position);
    append(w, maker);
    const end = add(w, new Leave(new ReturnExit(result)), false);
    append(w, end);
    const root = block(w);
    const checked = code(move(w), root);
    const choices = nesting(checked, ordered);
    const answer = choices.at(new Site(new Id<OperationRow>(end), 0));
    return (
        answer !== null &&
        answer.here &&
        answer.producer.position === maker &&
        !choices.spares(new Id<OperationRow>(end))
    );
}

export function remainingSite(): boolean {
    let w = new Writer();
    const input = slot(w, false, false);
    const value = slot(w, true, false);
    const dead = slot(w, true, false);
    const result = slot(w, true, false);
    const source = place(w, value);
    const maker = call(w, value);
    take(w, input);
    take(w, value);
    const use = call(w, result);
    const erased = add(w, new Not(slotAt(dead), placeAt(source)), false);
    append(w, maker);
    append(w, erased);
    append(w, use);
    const root = block(w);
    const checked = code(move(w), root);
    const choices = nesting(checked, ordered);
    const id = new Id<OperationRow>(use);
    const kept = choices.at(new Site(id, 1));
    return (
        choices.spares(new Id<OperationRow>(erased)) &&
        choices.at(new Site(id, 0)) === null &&
        kept !== null &&
        kept.here &&
        kept.producer.position === maker
    );
}
