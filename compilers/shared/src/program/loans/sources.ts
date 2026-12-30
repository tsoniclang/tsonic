import { Fillers } from "../../core/bodies/fillers.js";
import { Graph } from "../../base/order/graph.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { BodyRows } from "../../core/bodies/body.js";
import type { Build } from "../../core/operations/build.js";
import { Call, type Target, ValueTarget } from "../../core/operations/call.js";
import { CallableConstant } from "../../core/storage/constant.js";
import { Advance, Await, Choose, Scope } from "../../core/operations/control.js";
import { PointUses } from "../../core/bodies/uses.js";
import { Inputs, resultOf, partSlots } from "../../core/bodies/inputs.js";
import type { ExternalKey, InstanceKey } from "../../core/storage/key.js";
import type { Operation, OperationRow } from "../../core/operations/operation.js";
import { type Parts, partsOf } from "../../core/operations/parts.js";
import { type Place, type PlaceId, type Taken, TargetStep } from "../../core/storage/place.js";
import { type Action, type Frame, RunEnd } from "../../core/bodies/release.js";
import { CaptureSlot, InputSlot, type Slot, type SlotId } from "../../core/storage/slot.js";
import { Borrow, Copy, Move, Write } from "../../core/operations/transfer.js";
import { type Subject, usePut, type Verified } from "../../core/bodies/verified.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { ResultBinding } from "../../types/rows/origins.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { written } from "../rows/order.js";
import type { Outline } from "../rows/outline.js";
import type { Program } from "../rows/program.js";
import type { TypeContents } from "../types/type-contents.js";

// Whether an origin names the input. It counts the parameters without the receiver.
function names(binding: ResultBinding, receiver: boolean, position: uint32): boolean {
    for (let row: uint32 = 0; row < binding.count(); row += 1) {
        const parameter = binding.at(row).parameter;
        const before: uint32 = receiver ? 1 : 0;
        const input: uint32 = parameter === null ? 0 : parameter + before;
        if (input === position) {
            return true;
        }
    }
    return false;
}

// The loans of one body as edges between its slots.
class SlotLoans {
    // From the slot whose loans are passed on to the one that gets them, and back.
    passes: Graph;
    comes: Graph;
    // From the slot that is lent to the slot with the loan of it, and back.
    lends: Graph;
    lent: Graph;

    constructor(count: uint32) {
        this.passes = new Graph(count);
        this.comes = new Graph(count);
        this.lends = new Graph(count);
        this.lent = new Graph(count);
    }
}

// Reads the operations of one body.
class LoanSlots {
    private readonly program: borrow<Program, program>;
    private readonly contents: borrow<TypeContents, contents>;
    private readonly rows: borrow<BodyRows, rows>;
    private loans: mut<SlotLoans, loans>;

    constructor(program: Program, contents: TypeContents, rows: BodyRows, loans: mut<SlotLoans>) {
        this.program = program;
        this.contents = contents;
        this.rows = rows;
        this.loans = loans;
    }

    private inside(type: TypeId): boolean {
        return (
            this.contents.reads(type) ||
            this.contents.changes(type) ||
            this.contents.functions(type) ||
            this.contents.interfaces(type)
        );
    }

    private holds(id: SlotId): boolean {
        const slot = this.rows.slots.at(id);
        return !slot.content.owned() || this.inside(slot.type);
    }

    private lend(this: mut<LoanSlots>, storage: SlotId, loan: SlotId): void {
        this.loans.lends.connect(storage.position, loan.position);
        this.loans.lent.connect(loan.position, storage.position);
    }

    // Whether a loan can be put, through the slot, into what the slot refers to. A function cannot do it with its inputs
    // or captures.
    private fills(id: SlotId): boolean {
        const slot = this.rows.slots.at(id);
        return slot.content.mutable()
            ? this.inside(slot.type)
            : slot.content.owned() && this.contents.changes(slot.type);
    }

    private connect(this: mut<LoanSlots>, from: SlotId, to: SlotId): void {
        this.loans.passes.connect(from.position, to.position);
        this.loans.comes.connect(to.position, from.position);
    }

    // Two slots with the same loan for change both have what is put in through one of them.
    private pass(this: mut<LoanSlots>, from: Taken, to: SlotId): void {
        if (!is<Id<Slot>>(from) || !this.holds(from) || !this.holds(to)) {
            return;
        }
        this.connect(from, to);
        if (this.fills(from) && this.fills(to)) {
            this.connect(to, from);
        }
    }

    // What the caller has lent is a source of its own.
    given(this: mut<LoanSlots>): void {
        for (let position: uint32 = 0; position < this.rows.slots.count(); position += 1) {
            const id = new Id<Slot>(position);
            if (is<InputSlot | CaptureSlot>(this.rows.slots.at(id).role) && this.holds(id)) {
                this.lend(id, id);
            }
        }
    }

    private targeted(place: Place): boolean {
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            if (is<TargetStep>(this.rows.steps.at(this.rows.pool.at(place.steps, position)))) {
                return true;
            }
        }
        return false;
    }

    private borrowed(this: mut<LoanSlots>, operation: Borrow): void {
        const place = this.rows.places.at(operation.place);
        const root = place.root;
        if (!is<Id<Slot>>(root)) {
            return;
        }
        const direct = !this.targeted(place);
        if (direct) {
            this.lend(root, operation.result);
        }
        this.pass(root, operation.result);
        // Through a loan for change another loan can be put into the place.
        if (this.holds(root) && this.fills(operation.result)) {
            this.connect(operation.result, root);
        }
    }

    private taken(call: Call, position: uint32): Taken {
        return this.rows.taken.at(this.rows.pool.at(call.inputs, position));
    }

    private callee(value: Taken): TypeId {
        if (is<Id<Slot>>(value)) {
            return this.rows.slots.at(value).type;
        }
        const constant = this.program.rows.constants.at(value);
        if (!is<CallableConstant>(constant)) {
            throw new Error("Expected a function");
        }
        return constant.type;
    }
    // Whether the result can have a loan from this input. The function of an interface can have any of them.
    private named(target: Target, position: uint32): boolean {
        if (is<ValueTarget>(target)) {
            return names(this.program.types.resultBinding(this.callee(target.callee)), false, position);
        }
        if (!is<Id<InstanceKey> | Id<ExternalKey>>(target)) {
            return true;
        }
        const signature = is<Id<InstanceKey>>(target)
            ? this.program.rows.instances.at(target).signature
            : this.program.rows.externals.at(target).signature;
        return names(this.program.types.binding(signature.origins), signature.receiver, position);
    }

    private called(this: mut<LoanSlots>, call: Call): void {
        const target = call.target;
        const result = call.result;
        for (let position: uint32 = 0; position < call.inputs.count; position += 1) {
            const input = this.taken(call, position);
            if (result !== null && this.named(target, position)) {
                this.pass(input, result);
            }
            this.install(call, position);
        }
        // A function can give back what it has captured.
        if (result !== null && is<ValueTarget>(target)) {
            this.pass(target.callee, result);
        }
    }

    // The function can put a loan of another input into what this one refers to.
    private install(this: mut<LoanSlots>, call: Call, position: uint32): void {
        const into = this.taken(call, position);
        if (!is<Id<Slot>>(into)) {
            return;
        }
        const slot = this.rows.slots.at(into);
        if (!slot.content.mutable() || !this.inside(slot.type)) {
            return;
        }
        for (let other: uint32 = 0; other < call.inputs.count; other += 1) {
            const input = this.taken(call, other);
            if (other !== position) {
                this.pass(input, into);
            }
        }
    }

    private gathered(this: mut<LoanSlots>, operation: Build | Await | Advance, result: SlotId): void {
        let inputs = new Inputs();
        inputs.read(this.rows, operation);
        for (let position: uint32 = 0; position < inputs.count(); position += 1) {
            this.pass(inputs.at(position).slot, result);
        }
    }

    private copied(this: mut<LoanSlots>, place: PlaceId, result: SlotId): void {
        const root = this.rows.places.at(place).root;
        if (is<Id<Slot>>(root)) {
            this.pass(root, result);
        }
    }

    read(this: mut<LoanSlots>, operation: Operation): void {
        if (is<Borrow>(operation)) {
            this.borrowed(operation);
        } else if (is<Call>(operation)) {
            this.called(operation);
        } else if (is<Copy>(operation)) {
            this.copied(operation.place, operation.result);
        } else if (is<Move>(operation)) {
            this.copied(operation.place, operation.result);
        } else if (is<Write>(operation)) {
            const root = this.rows.places.at(operation.place).root;
            if (is<Id<Slot>>(root)) {
                this.pass(operation.value, root);
            }
        } else if (is<Parts>(operation)) {
            const slots = partSlots(this.rows, operation);
            const source = partsOf(operation);
            for (let position: uint32 = 0; position < slots.count(); position += 1) {
                this.pass(source, slots.at(position));
            }
        } else if (is<Build | Await | Advance>(operation)) {
            const result = resultOf(operation);
            if (result !== null) {
                this.gathered(operation, result);
            }
        }
    }
}

// Which slots a graph reaches. The work is in proportion to what is reached, so many slots can be asked one after another.
class Reached {
    private stamps: Uint32Vector;
    private stamp: uint32;
    found: IdList<Slot>;

    constructor(count: uint32) {
        this.stamps = zeros(count);
        this.stamp = 0;
        this.found = new IdList<Slot>();
    }

    begin(this: mut<Reached>): void {
        this.stamp += 1;
        this.found = new IdList<Slot>();
    }

    add(this: mut<Reached>, slot: uint32): void {
        if (this.stamps.at(slot) === this.stamp) {
            return;
        }
        this.stamps.replace(slot, this.stamp);
        this.found.append(new Id<Slot>(slot));
    }

    taken(this: owned<Reached>): IdList<Slot> {
        const empty = new IdList<Slot>();
        const found = move(this.found);
        this.found = move(empty);
        return move(found);
    }

    close(this: mut<Reached>, graph: Graph): void {
        for (let next: uint32 = 0; next < this.found.count(); next += 1) {
            for (let edge = graph.first(this.found.at(next).position); edge !== 0; edge = graph.next(edge)) {
                this.add(graph.target(edge));
            }
        }
    }
}

// What the loans of one body refer to, and how long. The answers do not follow the order of the operations: a variable
// that gets two loans one after the other refers to both. So they name too much, and never too little.
export class LoanSources {
    private readonly loans: SlotLoans;
    // From a slot to the operations that use it, each by its position.
    private readonly uses: Graph;
    // A release runs code that can use the loans of the slot.
    private readonly released: Uint32Vector;

    constructor(program: Program, contents: TypeContents, code: Verified) {
        const rows: borrow<BodyRows> = code.body.rows;
        let loans = new SlotLoans(rows.slots.count());
        let uses = new Graph(rows.slots.count());
        let slots = new LoanSlots(program, contents, rows, loans);
        slots.given();
        const points = new PointUses(code, new Fillers(code.body));
        if (!points.valid) {
            throw new Error("Missing checked loan operand");
        }
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const operation = code.body.row(id).operation;
            slots.read(operation);
            const run = code.uses(id);
            for (let i: uint32 = 0; i < run.count; i += 1) {
                const key = code.at(run, i);
                const use = code.use(key);
                const subject = subjectSlot(code, use.subject);
                const written = use.action.same(usePut) && !is<Write>(operation);
                // The support includes the direct subject. A fresh output
                // defines it, but can still read selectors and backing slots.
                const support = points.supporting(key);
                for (let j: uint32 = 0; j < support.count(); j += 1) {
                    const slot = support.at(j);
                    if (!written || subject === null || !slot.same(subject)) {
                        uses.connect(slot.position, id.position);
                    }
                }
            }
        }
        for (let i: uint32 = 0; i < code.frameRowCount(); i += 1) {
            resumedUses(uses, code, code.frameRow(new Id<Frame>(i)));
        }
        this.released = releasedSlots(code, points);
        this.uses = move(uses);
        this.loans = move(loans);
    }

    // The slots of this body that a loan in the slot can refer to. An input or a capture stands for what the caller has lent.
    of(slot: SlotId): IdList<Slot> {
        let holders = new Reached(this.uses.count());
        holders.begin();
        holders.add(slot.position);
        holders.close(this.loans.comes);
        let result = new Reached(this.uses.count());
        result.begin();
        for (let next: uint32 = 0; next < holders.found.count(); next += 1) {
            const holder = holders.found.at(next).position;
            for (let edge = this.loans.lent.first(holder); edge !== 0; edge = this.loans.lent.next(edge)) {
                result.add(this.loans.lent.target(edge));
            }
        }
        return move(result).taken();
    }

    // For each slot one more than the position, in the block of its scope, of the last operation that uses the slot or a
    // loan of it. Zero says that nothing uses it. A number above the size of the block is the end of the scope.
    lastUses(code: Verified, outline: Outline): Uint32Vector {
        return this.positions(code, outline, null);
    }

    // One more than the identity of the last operation, or zero when no operation alone is known to be last.
    lastOperations(code: Verified, outline: Outline): Uint32Vector {
        const rows: borrow<BodyRows> = code.body.rows;
        const order = written(code.body, code.body.root);
        let ranks = zeros(rows.operations.count());
        for (let i: uint32 = 0; i < order.count(); i += 1) {
            const id = order.at(i);
            ranks.replace(id.position, i + 1);
        }
        let result = this.positions(code, outline, ranks);
        for (let slot: uint32 = 0; slot < result.count(); slot += 1) {
            const rank = result.at(slot);
            if (rank === 0) {
                continue;
            }
            const scope = outline.scope(rows.slots.at(new Id<Slot>(slot)).scope);
            const last: uint32 = rank > order.count() ? 0 : lastInside(rows, outline, scope, order.at(rank - 1));
            result.replace(slot, last);
        }
        return move(result);
    }

    // Without ranks, compare uses in the block of the slot. With ranks, distinguish operations of the same statement.
    private positions(code: Verified, outline: Outline, ranks: Uint32Vector | null): Uint32Vector {
        const rows: borrow<BodyRows> = code.body.rows;
        const count = rows.slots.count();
        let result = zeros(count);
        let reached = new Reached(count);
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            reached.begin();
            reached.add(slot);
            for (let edge = this.loans.lends.first(slot); edge !== 0; edge = this.loans.lends.next(edge)) {
                reached.add(this.loans.lends.target(edge));
            }
            // What the slot itself passes on is no loan of the slot.
            this.follow(reached);
            const block = outline.scope(rows.slots.at(new Id<Slot>(slot)).scope);
            let last: uint32 = 0;
            for (let next: uint32 = 0; next < reached.found.count(); next += 1) {
                const use = this.last(rows, outline, block, reached.found.at(next), ranks);
                if (use > last) {
                    last = use;
                }
            }
            result.replace(slot, last);
        }
        return move(result);
    }

    private follow(reached: mut<Reached>): void {
        for (let next: uint32 = 1; next < reached.found.count(); next += 1) {
            const from = reached.found.at(next).position;
            for (let edge = this.loans.passes.first(from); edge !== 0; edge = this.loans.passes.next(edge)) {
                reached.add(this.loans.passes.target(edge));
            }
        }
    }

    private last(rows: BodyRows, outline: Outline, block: uint32, slot: SlotId, ranks: Uint32Vector | null): uint32 {
        const end = ranks === null ? outline.size(block) + 1 : ranks.count() + 1;
        let result: uint32 = 0;
        for (let edge = this.uses.first(slot.position); edge !== 0; edge = this.uses.next(edge)) {
            const operation = new Id<OperationRow>(this.uses.target(edge));
            if (!outline.within(block, operation)) {
                return end;
            }
            const use = ranks === null ? outline.inBlock(operation, block) + 1 : ranks.at(operation.position);
            if (use > result) {
                result = use;
            }
        }
        if (this.released.at(slot.position) === 0) {
            return result;
        }
        // A release is not a single read at an operation.
        if (ranks !== null) {
            return end;
        }
        // The slot is released at the end of its own scope at the latest.
        const own = outline.scope(rows.slots.at(slot).scope);
        const owner = outline.owner(own);
        if (own === block || owner === 0) {
            return end;
        }
        const around = new Id<OperationRow>(owner - 1);
        const use = outline.within(block, around) ? outline.inBlock(around, block) + 1 : end;
        return use > result ? use : result;
    }
}

function subjectSlot(code: Verified, id: Subject): SlotId | null {
    if (is<Id<Slot>>(id)) {
        return id;
    }
    if (!is<Id<Place>>(id)) {
        return null;
    }
    const root = code.body.place(id).root;
    return is<Id<Slot>>(root) ? root : null;
}

function resumedUses(graph: mut<Graph>, code: Verified, frame: Frame): void {
    const position = frame.point.position;
    const ready = frame.ready;
    if (ready !== null) {
        graph.connect(ready.position, position);
    }
    const outstanding = frame.outstanding;
    if (outstanding !== null) {
        graph.connect(outstanding.position, position);
    }
    for (let i: uint32 = 0; i < frame.live.count; i += 1) {
        const item = code.livePlace(code.at(frame.live, i));
        const slot = subjectSlot(code, item.place);
        if (slot !== null) {
            graph.connect(slot.position, position);
        }
        for (let j: uint32 = 0; j < item.indices.count; j += 1) {
            graph.connect(code.at(item.indices, j).position, position);
        }
        for (let j: uint32 = 0; j < item.supports.count; j += 1) {
            const support = code.support(code.at(item.supports, j));
            const backing = subjectSlot(code, support.backing);
            if (backing !== null) {
                graph.connect(backing.position, position);
            }
        }
    }
}

// A scope and a choice cannot take a second way through a use. A loop or a handler can.
function lastInside(rows: BodyRows, outline: Outline, scope: uint32, operation: Id<OperationRow>): uint32 {
    let block = outline.spot(operation).block;
    while (block !== scope) {
        const owner = new Id<OperationRow>(outline.owner(block) - 1);
        if (!is<Scope | Choose>(rows.operations.at(owner).operation)) {
            return 0;
        }
        block = outline.spot(owner).block;
    }
    return operation.position + 1;
}

function releasedSlots(code: Verified, points: PointUses): Uint32Vector {
    let result = zeros(code.body.slotCount());
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const id = new Id<Action>(i);
        const work = code.action(id).work;
        if (is<RunEnd>(work) && code.release(work.step).plain) {
            continue;
        }
        const run = code.uses(id);
        for (let j: uint32 = 0; j < run.count; j += 1) {
            const support = points.supporting(code.at(run, j));
            for (let k: uint32 = 0; k < support.count(); k += 1) {
                result.replace(support.at(k).position, 1);
            }
        }
    }
    return move(result);
}
