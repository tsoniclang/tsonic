import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Block } from "../../core/storage/block.js";
import type { BodyRows } from "../../core/bodies/body.js";
import {
    ArrayBuild,
    ArrayFill,
    Begin,
    type Build,
    Capture,
    ClosureBuild,
    Complete,
    InterfaceBuild,
    Join,
    Quoted,
    Widen,
} from "../../core/operations/build.js";
import { Call, type Target, ValueTarget } from "../../core/operations/call.js";
import {
    Arithmetic,
    Bound,
    Compare,
    type Compute,
    Convert,
    Not,
    OpenCompute,
    Test,
    Unary,
} from "../../core/operations/compute.js";
import type { Constant, ConstantId } from "../../core/storage/constant.js";
import {
    Background,
    Advance,
    Element,
    type Item,
    Produce,
    Scalar,
    Await,
    BreakExit,
    Choose,
    ContinueExit,
    type Control,
    type Exit,
    Finalizer,
    Handler,
    Leave,
    Loop,
    Protect,
    ReturnExit,
    Scope,
    ThrowExit,
    Yield,
} from "../../core/operations/control.js";
import { builtSlot, computedSlot } from "../../core/bodies/inputs.js";
import type { ScopeId } from "../../core/storage/marks.js";
import { type Operation, type OperationId, OperationRow } from "../../core/operations/operation.js";
import { NamedElement, OtherElements, type Parts, Unpack, UnpackList } from "../../core/operations/parts.js";
import {
    ElementStep,
    type Operand,
    Place,
    type PlaceId,
    SharedStep,
    type Step,
    type Taken,
} from "../../core/storage/place.js";
import type { Pool } from "../../core/storage/pool.js";
import type { Run, BodyPool } from "../../core/storage/run.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { Split } from "../../core/operations/split.js";
import { Borrow, Copy, Move, Pin, type Transfer, Unpin, Write } from "../../core/operations/transfer.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { rowAt } from "../../platform/list.js";
import { NumericConversion, NumericOperation } from "../../types/domains/operators.js";
import type { Kept } from "./kept.js";
import type { Retained } from "./retained.js";
import type { Uses } from "./uses.js";

// One more than the new number of each row, or zero if it is not left.
function numbered(marks: Uint32Vector): Uint32Vector {
    let result = new Uint32Vector(marks.count());
    let next: uint32 = 0;
    for (let i: uint32 = 0; i < marks.count(); i += 1) {
        if (marks.at(i) !== 0) {
            next += 1;
        }
        result.append(marks.at(i) === 0 ? 0 : next);
    }
    return move(result);
}

function renumbered<Row>(numbers: Uint32Vector, id: Id<Row>): Id<Row> {
    const number = numbers.at(id.position);
    if (number === 0) {
        throw new Error("A retained row refers to a removed row");
    }
    return new Id<Row>(number - 1);
}

// Pop in source order, including each selected block at the position of its erased decision.
function enqueue(kept: Kept, list: uint32, pending: mut<IdList<OperationRow>>): void {
    const operations: borrow<IdList<OperationRow>> = rowAt(kept.lists, list);
    for (let i = operations.count(); i > 0; i -= 1) {
        pending.append(operations.at(i - 1));
    }
}

// The rows of a body with the numbers that they have once the others are gone. The runs go into the pool of the new body.
export class Renumbering {
    private readonly rows: borrow<BodyRows, rows>;
    readonly kept: borrow<Kept, kept>;
    private readonly selected: borrow<Retained, uses>;
    private readonly slots: Uint32Vector;
    private readonly steps: Uint32Vector;
    private readonly members: Uint32Vector;
    private readonly places: Uint32Vector;
    private readonly taken: Uint32Vector;
    private readonly captures: Uint32Vector;
    private readonly elements: Uint32Vector;
    private readonly scopes: Uint32Vector;
    private readonly loops: Uint32Vector;
    private readonly operations: Uint32Vector;

    constructor(rows: BodyRows, uses: Uses, kept: Kept) {
        this.rows = rows;
        this.kept = kept;
        this.selected = uses.retained();
        this.slots = numbered(uses.slots);
        this.steps = numbered(uses.steps);
        this.members = numbered(uses.members);
        this.places = numbered(uses.places);
        this.taken = numbered(uses.taken);
        this.captures = numbered(uses.captures);
        this.elements = numbered(uses.elements);
        this.scopes = numbered(uses.scopes);
        this.loops = numbered(uses.loops);
        let operations = new Uint32Vector(rows.operations.count());
        let next: uint32 = 0;
        for (let i: uint32 = 0; i < rows.operations.count(); i += 1) {
            const width = kept.width(new Id<OperationRow>(i));
            operations.append(width === 0 ? 0 : next + 1);
            next += width;
        }
        this.operations = move(operations);
    }

    retained(): borrow<Retained, this> {
        return this.selected;
    }

    first(id: OperationId): OperationId {
        return renumbered(this.operations, id);
    }

    slot(id: SlotId): SlotId {
        return renumbered(this.slots, id);
    }
    private filled(result: SlotId | null): SlotId {
        if (result === null) {
            throw new Error("An operation without a result");
        }
        return this.slot(result);
    }

    private maybe(id: SlotId | null): SlotId | null {
        return id === null ? null : this.slot(id);
    }
    place(id: PlaceId): PlaceId {
        return renumbered(this.places, id);
    }
    private value(value: Taken): Taken {
        return is<Id<Constant>>(value) ? value : this.slot(value);
    }
    private operand(value: Operand): Operand {
        return is<Id<Constant>>(value) ? value : this.place(value);
    }

    scope(id: ScopeId): ScopeId {
        return renumbered(this.scopes, id);
    }

    private run<Row>(pool: mut<Pool<BodyPool>>, numbers: Uint32Vector, run: Run<Row, BodyPool>): Run<Row, BodyPool> {
        let ids = new IdList<Row>();
        for (let i: uint32 = 0; i < run.count; i += 1) {
            ids.append(renumbered(numbers, this.rows.pool.at(run, i)));
        }
        return pool.run(ids);
    }

    slotsOf(pool: mut<Pool<BodyPool>>, run: Run<Slot, BodyPool>): Run<Slot, BodyPool> {
        return this.run(pool, this.slots, run);
    }

    list(result: mut<BodyRows>, list: uint32): Block {
        let pending = new IdList<OperationRow>();
        let ids = new IdList<OperationRow>();
        enqueue(this.kept, list, pending);
        while (pending.count() !== 0) {
            const id = pending.pop();
            if (!this.kept.has(id)) {
                const answer = this.kept.chosen(id);
                if (answer !== null) {
                    enqueue(this.kept, this.kept.list(id, answer ? 0 : 1), pending);
                }
                continue;
            }
            const first = this.first(id);
            ids.append(first);
            if (this.kept.width(id) === 2) {
                ids.append(new Id<OperationRow>(first.position + 1));
            }
        }
        return result.block(ids);
    }

    private block(result: mut<BodyRows>, id: OperationId, part: uint32): Block {
        return this.list(result, this.kept.list(id, part));
    }

    step(pool: mut<Pool<BodyPool>>, row: Step): Step {
        if (is<ElementStep>(row)) {
            const check =
                row.bound === null ? null : renumbered(this.operations, new Id<OperationRow>(row.bound)).position;
            return new ElementStep(this.value(row.index), row.type, check);
        }
        if (is<SharedStep>(row)) {
            return new SharedStep(row.name, row.type, this.run(pool, this.members, row.fields));
        }
        return row;
    }

    placed(pool: mut<Pool<BodyPool>>, row: Place): Place {
        const root = row.root;
        return new Place(is<Id<Slot>>(root) ? this.slot(root) : root, this.run(pool, this.steps, row.steps), row.type);
    }

    input(value: Taken): Taken {
        return this.value(value);
    }
    captured(row: Capture): Capture {
        return new Capture(this.slot(row.value), this.place(row.source), row.use);
    }
    element(row: NamedElement): NamedElement {
        return new NamedElement(row.position, this.slot(row.slot));
    }

    private transfer(op: Transfer): Transfer {
        if (is<Move>(op)) {
            return new Move(this.slot(op.result), this.place(op.place));
        }
        if (is<Copy>(op)) {
            return new Copy(this.slot(op.result), this.place(op.place));
        }
        if (is<Borrow>(op)) {
            return new Borrow(this.slot(op.result), this.place(op.place), op.access, op.view);
        }
        if (is<Pin>(op)) {
            return new Pin(this.slot(op.result), this.place(op.place));
        }
        if (is<Unpin>(op)) {
            return new Unpin(this.slot(op.pin));
        }
        return new Write(this.place(op.place), this.value(op.value), op.view);
    }

    private compute(pool: mut<Pool<BodyPool>>, id: OperationId, op: Compute): Compute {
        const output = computedSlot(op);
        if (is<Bound>(op)) {
            return new Bound(this.operand(op.index), this.operand(op.length), op.comparison, op.fails, op.acknowledged);
        }
        const result = this.filled(output);
        if (is<Arithmetic>(op)) {
            const pair = new NumericOperation(op.operator, op.domain, op.policy);
            return new Arithmetic(result, pair, this.operand(op.left), this.operand(op.right), op.fails);
        }
        if (is<Unary>(op)) {
            return new Unary(result, new NumericOperation(op.operator, op.domain, op.policy), this.operand(op.operand));
        }
        if (is<Compare>(op)) {
            return new Compare(result, op.relation, op.subject, this.operand(op.left), this.operand(op.right));
        }
        if (is<Not>(op)) {
            return new Not(result, this.operand(op.operand));
        }
        if (is<Convert>(op)) {
            return new Convert(
                result,
                new NumericConversion(op.from, op.to, op.policy),
                this.operand(op.operand),
                op.fails,
            );
        }
        if (is<OpenCompute>(op)) {
            const right = op.right === null ? null : this.operand(op.right);
            return new OpenCompute(result, op.operation, this.operand(op.left), right, op.fails);
        }
        const match = this.kept.matched(id);
        if (match !== null) {
            return new Test(result, this.place(op.place), pool.single(match), null, op.view);
        }
        // The arms are types, and those have no new numbers.
        return new Test(result, this.place(op.place), pool.copyRun(this.rows.pool, op.arms), op.predicate, op.view);
    }

    private build(pool: mut<Pool<BodyPool>>, op: Build): Build {
        const output = builtSlot(op);
        if (is<Complete>(op)) {
            return new Complete(this.slot(op.object));
        }
        const result = this.filled(output);
        if (is<Begin>(op)) {
            return new Begin(result, op.type);
        }
        if (is<ArrayFill>(op)) {
            return new ArrayFill(result, op.type);
        }
        if (is<ArrayBuild>(op)) {
            return new ArrayBuild(result, op.type, this.run(pool, this.taken, op.elements));
        }
        if (is<Join>(op)) {
            return new Join(result, this.run(pool, this.taken, op.parts));
        }
        if (is<InterfaceBuild>(op)) {
            return new InterfaceBuild(result, op.delivery, this.slot(op.value), op.access);
        }
        if (is<Quoted>(op)) {
            return new Quoted(result, op.type, op.quotation);
        }
        if (is<Widen>(op)) {
            return new Widen(result, op.from, op.to, this.value(op.value));
        }
        return new ClosureBuild(result, op.body, this.run(pool, this.captures, op.captures), op.exclusive);
    }

    private parts(pool: mut<Pool<BodyPool>>, op: Parts): Parts {
        if (is<Unpack>(op)) {
            return new Unpack(this.slot(op.value), this.run(pool, this.slots, op.parts));
        }
        if (is<Split>(op)) {
            return new Split(
                this.slot(op.first),
                this.slot(op.second),
                this.slot(op.source),
                this.operand(op.at),
                op.fails,
            );
        }
        const others = new OtherElements(this.maybe(op.others.skipped), this.maybe(op.others.tail));
        return new UnpackList(
            this.slot(op.value),
            this.maybe(op.count),
            op.width,
            this.run(pool, this.elements, op.named),
            others,
        );
    }

    private call(pool: mut<Pool<BodyPool>>, op: Call): Call {
        const target = op.target;
        const chosen: Target = is<ValueTarget>(target)
            ? new ValueTarget(this.value(target.callee), target.known, target.mode)
            : target;
        return new Call(this.maybe(op.result), chosen, this.run(pool, this.taken, op.inputs));
    }

    private exit(exit: Exit): Exit {
        if (is<ReturnExit>(exit)) {
            return new ReturnExit(this.maybe(exit.value));
        }
        if (is<BreakExit>(exit)) {
            return new BreakExit(renumbered(this.loops, exit.loop));
        }
        if (is<ContinueExit>(exit)) {
            return new ContinueExit(renumbered(this.loops, exit.loop));
        }
        return new ThrowExit(this.value(exit.error));
    }

    private protect(result: mut<BodyRows>, id: OperationId, op: Protect): Protect {
        const body = this.block(result, id, 0);
        const handler = op.handler;
        const caught =
            handler === null || !this.kept.handles(id)
                ? null
                : new Handler(this.slot(handler.error), this.block(result, id, 1));
        const last: uint32 = handler === null ? 1 : 2;
        const finalizer = op.finalizer;
        return new Protect(
            body,
            caught,
            finalizer === null ? null : new Finalizer(this.slot(finalizer.pending), this.block(result, id, last)),
        );
    }

    private item(item: Item): Item {
        if (is<Element>(item)) {
            return new Element(this.slot(item.at));
        }
        if (is<Scalar>(item)) {
            return new Scalar(this.slot(item.value));
        }
        return new Produce(this.slot(item.value), item.waits);
    }

    private control(result: mut<BodyRows>, id: OperationId, op: Control, literal: ConstantId | null): Control {
        if (is<Scope>(op)) {
            return new Scope(this.scope(op.mark), this.block(result, id, 0));
        }
        if (is<Choose>(op)) {
            const yes = this.block(result, id, 0);
            const test = literal === null ? this.operand(op.test) : literal;
            return new Choose(test, yes, this.block(result, id, 1));
        }
        if (is<Loop>(op)) {
            const body = this.block(result, id, 0);
            return new Loop(renumbered(this.loops, op.mark), body, this.block(result, id, 1));
        }
        if (is<Protect>(op)) {
            return this.protect(result, id, op);
        }
        if (is<Leave>(op)) {
            return new Leave(this.exit(op.exit));
        }
        if (is<Await>(op)) {
            return new Await(this.maybe(op.result), this.value(op.task));
        }
        if (is<Background>(op)) {
            return new Background(this.slot(op.value), op.mixed);
        }
        if (is<Yield>(op)) {
            return new Yield(this.value(op.value));
        }
        if (!is<Advance>(op)) {
            return op;
        }
        return new Advance(this.slot(op.source), this.item(op.item), this.block(result, id, 0));
    }

    operation(result: mut<BodyRows>, id: OperationId, op: Operation, literal: ConstantId | null): Operation {
        if (is<Transfer>(op)) {
            return this.transfer(op);
        }
        if (is<Compute>(op)) {
            return this.compute(result.pool, id, op);
        }
        if (is<Build>(op)) {
            return this.build(result.pool, op);
        }
        if (is<Parts>(op)) {
            return this.parts(result.pool, op);
        }
        return is<Call>(op) ? this.call(result.pool, op) : this.control(result, id, op, literal);
    }
}
