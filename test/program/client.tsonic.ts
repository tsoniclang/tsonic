import { Id } from "../../src/base/identity/id.js";
import { Table } from "../../src/base/identity/table.js";
import { ClassForm, ClassLayout, type Field } from "../../src/core/storage/layout.js";
import { Site } from "../../src/program/rows/boundary.js";
import { createList } from "../../src/platform/list.js";
import type { Declaration } from "../../src/names/declarations/declaration.js";
import type { TypeRow, TypeId } from "../../src/types/rows/type-rows.js";
import { IdList } from "../../src/base/identity/list.js";
import { Arena } from "../../src/base/identity/arena.js";
import { Block } from "../../src/core/storage/block.js";
import { Body, BodyRows } from "../../src/core/bodies/body.js";
import { Call } from "../../src/core/operations/call.js";
import type { InstanceKey } from "../../src/core/storage/key.js";
import { Bound, Compare } from "../../src/core/operations/compute.js";
import { compareText, relationEqual } from "../../src/types/domains/operators.js";
import { Advance, Await, Choose, Scope } from "../../src/core/operations/control.js";
import { ElementUses } from "../../src/core/bodies/element-uses.js";
import { Edge, wayCompleted, wayFailed } from "../../src/core/bodies/edge.js";
import { ScopeMark } from "../../src/core/storage/marks.js";
import { type Operation, OperationRow } from "../../src/core/operations/operation.js";
import { Origin, roleWritten } from "../../src/core/storage/origin.js";
import { ElementStep, FieldStep, PayloadStep, Place, type Step, type Taken, TargetStep } from "../../src/core/storage/place.js";
import { always, type Continuation, type LivePlace, Release, ReleaseList, type ReleaseListId, ScopeExit } from "../../src/core/bodies/release.js";
import { Run } from "../../src/core/storage/run.js";
import { localSlot, Slot, temporarySlot } from "../../src/core/storage/slot.js";
import { Borrow, Copy, Pin, Unpin, Write } from "../../src/core/operations/transfer.js";
import { Facts, OperationFacts, Outcome, Verified } from "../../src/core/bodies/verified.js";
import { move, type mut, type owned, type uint32 } from "../../src/platform/core.js";
import { lateNesting, nesting, Nesting } from "../../src/program/reads/nesting.js";
import { Program, ProgramRows } from "../../src/program/rows/program.js";
import { TypeContents } from "../../src/program/types/type-contents.js";
import type { Lines } from "../../src/source/position.js";
import type { Node } from "../../src/syntax/nodes/node.js";
import { kindInt32, kindNominal } from "../../src/types/domains/domains.js";
import { Types } from "../../src/types/formation/formation.js";
import { mutablePassing, ownedPassing, readPassing } from "../../src/types/rows/type-rows.js";

// Writes the body of a function from plain numbers. Lists are gathered first and taken by the next row that needs them.
export class Writer {
    rows: BodyRows;
    facts: Facts;
    steps: IdList<Step>;
    taken: IdList<Taken>;
    operations: IdList<OperationRow>;
    blocks: Arena<Block>;

    constructor() {
        this.rows = new BodyRows();
        this.facts = new Facts();
        this.steps = new IdList<Step>();
        this.taken = new IdList<Taken>();
        this.operations = new IdList<OperationRow>();
        this.blocks = new Arena<Block>();
    }
}

function type(): TypeId { return new Id<TypeRow>(0); }
// A `@reference` class.
function handle(): TypeId { return new Id<TypeRow>(1); }
function slotAt(position: uint32): Id<Slot> { return new Id<Slot>(position); }
function placeAt(position: uint32): Id<Place> { return new Id<Place>(position); }

function blockAt(writer: Writer, position: uint32): Block { return writer.blocks.at(new Id<Block>(position)); }

function add(writer: mut<Writer>, operation: Operation, hook: boolean): uint32 {
    const previous: ReleaseListId | null = hook ? new Id<ReleaseList>(0) : null;
    writer.facts.operations.append(new OperationFacts(new Outcome(true, true, true, false), previous, new Run<LivePlace>(0, 0), new Run<Continuation>(0, 0)));
    writer.facts.spare.append(false);
    return writer.rows.operations.add(new OperationRow(new Origin(new Id<Node>(0), roleWritten), operation)).position;
}

export function createWriter(): Writer { return new Writer(); }

export function slot(writer: mut<Writer>, temporary: boolean, loan: boolean): uint32 {
    const row = new Slot(temporary ? temporarySlot : localSlot, type(), loan ? mutablePassing : ownedPassing, null, new Id<ScopeMark>(0));
    return writer.rows.slots.add(row).position;
}

export function handleSlot(writer: mut<Writer>, temporary: boolean): uint32 {
    return writer.rows.slots.add(new Slot(temporary ? temporarySlot : localSlot, handle(), ownedPassing, null, new Id<ScopeMark>(0))).position;
}

export function field(writer: mut<Writer>): void { writer.steps.append(writer.rows.steps.add(new FieldStep(0, type()))); }
export function target(writer: mut<Writer>): void { writer.steps.append(writer.rows.steps.add(new TargetStep(type()))); }
export function payload(writer: mut<Writer>): void { writer.steps.append(writer.rows.steps.add(new PayloadStep(type()))); }
export function element(writer: mut<Writer>, index: uint32): void {
    writer.steps.append(writer.rows.steps.add(new ElementStep(slotAt(index), type(), null)));
}

export function place(writer: mut<Writer>, root: uint32): uint32 {
    const steps = writer.rows.pool.run(writer.steps);
    writer.steps.clear();
    return writer.rows.places.add(new Place(slotAt(root), steps, type())).position;
}

export function take(writer: mut<Writer>, value: uint32): void { writer.taken.append(writer.rows.taken.add(slotAt(value))); }

export function copy(writer: mut<Writer>, result: uint32, source: uint32): uint32 {
    return add(writer, new Copy(slotAt(result), placeAt(source), false), false);
}

export function lend(writer: mut<Writer>, result: uint32, source: uint32, changes: boolean): uint32 {
    const view = writer.rows.places.at(placeAt(source)).type;
    return add(writer, new Borrow(slotAt(result), placeAt(source), changes ? mutablePassing : readPassing, view), false);
}

export function write(writer: mut<Writer>, destination: uint32, value: uint32, hook: boolean): uint32 {
    return add(writer, new Write(placeAt(destination), slotAt(value), null), hook);
}

export function compare(writer: mut<Writer>, result: uint32, left: uint32, right: uint32): uint32 {
    return add(writer, new Compare(slotAt(result), relationEqual, compareText, placeAt(left), placeAt(right)), false);
}

export function bound(writer: mut<Writer>, index: uint32, length: uint32): uint32 {
    return add(writer, new Bound(placeAt(index), placeAt(length), new Id<Node>(0), true, false), false);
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
    return add(writer, new Advance(slotAt(result), slotAt(sequence), new Block(0, 0), false), false);
}

export function pin(writer: mut<Writer>, result: uint32, held: uint32): uint32 {
    return add(writer, new Pin(slotAt(result), placeAt(held)), false);
}

export function unpin(writer: mut<Writer>, held: uint32): uint32 { return add(writer, new Unpin(slotAt(held)), false); }

export function choose(writer: mut<Writer>, test: uint32, yes: uint32, no: uint32): uint32 {
    const operation = new Choose(placeAt(test), blockAt(writer, yes), blockAt(writer, no));
    return add(writer, operation, false);
}

// With `plain` the end of the scope has one release.
export function scope(writer: mut<Writer>, body: uint32, plain: boolean | null): uint32 {
    const mark = writer.rows.scopes.add(new ScopeMark());
    let exits = new IdList<ScopeExit>();
    if (plain !== null) {
        const step = writer.facts.releases.add(new Release(placeAt(0), type(), always, plain));
        const list = writer.facts.lists.add(new ReleaseList(step, null));
        exits.append(writer.facts.exits.add(new ScopeExit(mark, new Edge(new Id<OperationRow>(0), wayCompleted), list)));
    }
    const list = writer.facts.pool.run(exits);
    writer.facts.scopes.append(list);
    const operation = new Scope(mark, blockAt(writer, body));
    return add(writer, operation, false);
}

export function append(writer: mut<Writer>, operation: uint32): void { writer.operations.append(new Id<OperationRow>(operation)); }

export function block(writer: mut<Writer>): uint32 {
    const row = writer.rows.block(writer.operations);
    writer.operations.clear();
    return writer.blocks.add(row).position;
}

export function release(writer: mut<Writer>, owner: uint32, plain: boolean): void {
    writer.facts.releases.add(new Release(placeAt(owner), type(), always, plain));
}

function code(writer: owned<Writer>, root: uint32): Verified {
    const block = blockAt(writer, root);
    const noRows = new BodyRows();
    const noFacts = new Facts();
    const rows = move(writer.rows);
    writer.rows = move(noRows);
    const facts = move(writer.facts);
    writer.facts = move(noFacts);
    const body = new Body(move(rows), new Run<Slot>(0, 0), new Run<Slot>(0, 0), null, block);
    return new Verified(move(body), move(facts));
}

export function analyse(writer: owned<Writer>, root: uint32): Nesting { return nesting(code(move(writer), root)); }

// The type 0 is a number, and the type 1 the class of `handle`.
export function analyseLate(writer: owned<Writer>, root: uint32): Nesting {
    let types = new Types();
    types.primitive(kindInt32);
    types.nominal(new Id<Declaration>(0), new IdList<TypeRow>(), kindNominal);
    let rows = new ProgramRows();
    const origin = new Origin(new Id<Node>(0), roleWritten);
    rows.addClass(new ClassLayout(origin, handle(), "Handle", new ClassForm(true, null, true, null, null), new Run<Field>(0, 0)));
    const program = new Program(move(types), move(rows), new Table<Node, Site>(), createList<Lines>(), null);
    return lateNesting(new TypeContents(program), code(move(writer), root));
}

export function nests(nesting: Nesting, temporary: uint32): boolean { return nesting.nests(slotAt(temporary)); }

export function indexed(writer: mut<Writer>, index: uint32, check: uint32 | null): void {
    writer.steps.append(writer.rows.steps.add(new ElementStep(slotAt(index), type(), check)));
}

export function checked(writer: mut<Writer>, index: uint32, length: uint32, fails: boolean, acknowledged: boolean): uint32 {
    return add(writer, new Bound(placeAt(index), placeAt(length), new Id<Node>(0), fails, acknowledged), false);
}

export function failureExit(writer: mut<Writer>, owner: uint32, check: uint32): void {
    const mark = writer.rows.scopes.add(new ScopeMark());
    const step = writer.facts.releases.add(new Release(placeAt(owner), type(), always, false));
    const list = writer.facts.lists.add(new ReleaseList(step, null));
    let exits = new IdList<ScopeExit>();
    exits.append(writer.facts.exits.add(new ScopeExit(mark, new Edge(new Id<OperationRow>(check), wayFailed), list)));
    writer.facts.scopes.append(writer.facts.pool.run(exits));
}

export function following(writer: owned<Writer>, root: uint32, position: uint32, test: boolean): uint32 | null {
    const verified = code(move(writer), root);
    const uses = new ElementUses(verified);
    const id = uses.following(verified, verified.body.root, position, test);
    return id === null ? null : id.position;
}
