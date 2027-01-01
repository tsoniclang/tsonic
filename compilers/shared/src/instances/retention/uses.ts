import type { OpenScalar, OpenQuotation } from "../../core/bodies/links.js";
import type { Target } from "../../core/operations/call.js";
import type { Pause } from "../../core/bodies/links.js";
import type { ExpressionKind } from "../../core/bodies/expressions.js";
import type { borrow } from "../../platform/core.js";
import { Retained } from "./retained.js";
import { FunctionValue, Literal } from "../../core/bodies/expressions.js";
import type { Child } from "../../core/bodies/links.js";
import { Choose as Switch } from "../../core/bodies/statements.js";
import { ExpressionRef, StatementRef } from "../../core/bodies/structure.js";
import { type List, rowAt, rowCount } from "../../platform/list.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body, BodyRows } from "../../core/bodies/body.js";
import {
    ArrayBuild,
    type Build,
    type Capture,
    ClosureBuild,
    Complete,
    InterfaceBuild,
    Join,
    Widen,
} from "../../core/operations/build.js";
import { Call, ValueTarget } from "../../core/operations/call.js";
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
    Await,
    BreakExit,
    Choose,
    ContinueExit,
    type Control,
    type Exit,
    Leave,
    Loop,
    Protect,
    ReturnExit,
    Scope,
    ThrowExit,
    Yield,
} from "../../core/operations/control.js";
import { resultOf } from "../../core/bodies/inputs.js";
import { ClosureKey } from "../../core/storage/key.js";
import { rootScope } from "../../core/storage/marks.js";
import type { Operation, OperationRow } from "../../core/operations/operation.js";
import { type Parts, partsOf, Unpack } from "../../core/operations/parts.js";
import {
    ElementStep,
    type Operand,
    type PlaceId,
    SharedStep,
    type Step,
    type Taken,
} from "../../core/storage/place.js";
import type { Run, BodyPool } from "../../core/storage/run.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { Split } from "../../core/operations/split.js";
import { Borrow, Copy, Move, Pin, type Transfer, Unpin } from "../../core/operations/transfer.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import type { Kept } from "./kept.js";

// What the operations of a body that are left name. Each vector has a one for a row that is used.
export class Uses {
    private selection: Retained;
    slots: Uint32Vector;
    steps: Uint32Vector;
    members: Uint32Vector;
    places: Uint32Vector;
    taken: Uint32Vector;
    captures: Uint32Vector;
    elements: Uint32Vector;
    scopes: Uint32Vector;
    loops: Uint32Vector;
    // As they are named, so one can be there more than once.
    constants: IdList<Constant>;
    closures: IdList<ClosureKey>;

    constructor(body: Body, kept: Kept) {
        const tree = body.structure();
        this.selection = new Retained(tree, kept);
        this.slots = zeros(body.rows.slots.count());
        this.steps = zeros(body.rows.steps.count());
        this.members = zeros(body.rows.members.count());
        this.places = zeros(body.rows.places.count());
        this.taken = zeros(body.rows.taken.count());
        this.captures = zeros(body.rows.captures.count());
        this.elements = zeros(body.rows.elements.count());
        this.scopes = zeros(body.rows.scopes.count());
        this.loops = zeros(body.rows.loops.count());
        this.constants = new IdList<Constant>();
        this.closures = new IdList<ClosureKey>();
        this.scopes.replace(rootScope().position, 1);
        this.slotRun(body.rows, body.inputs);
        this.slotRun(body.rows, body.captures);
        for (let i: uint32 = 0; i < body.rows.operations.count(); i += 1) {
            const id = new Id<OperationRow>(i);
            if (!kept.has(id)) {
                continue;
            }
            const operation = body.rows.operations.at(id).operation;
            this.operation(body.rows, operation);
            const handler = is<Protect>(operation) && kept.handles(id) ? operation.handler : null;
            if (handler !== null) {
                this.slot(body.rows, handler.error);
            }
        }
        this.selection.storage(tree, this.slots, this.scopes);
        for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
            const id = new StatementRef(tree.owner, i);
            if (!this.selection.statement(id)) {
                continue;
            }
            const statement = rowAt(tree.statements, i);
            const destination = statement.destination;
            if (destination !== null) {
                this.place(body.rows, destination);
            }
            if (is<Switch<Child>>(statement.kind)) {
                const cases = this.selection.cases(id);
                for (let j: uint32 = 0; j < rowCount(cases.arms); j += 1) {
                    const constants: borrow<List<ConstantId> | null> = rowAt(cases.arms, j).constants;
                    if (constants !== null) {
                        for (let k: uint32 = 0; k < rowCount(constants); k += 1) {
                            this.constants.append(rowAt(constants, k));
                        }
                    }
                }
            }
        }
        for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
            if (!this.selection.expression(new ExpressionRef(tree.owner, i))) {
                continue;
            }
            const op: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = rowAt(
                tree.expressions,
                i,
            ).kind;
            if (is<Literal>(op)) {
                this.constants.append(op.constant);
            } else if (is<FunctionValue<Child>>(op)) {
                const key = op.functionId;
                if (is<Id<ClosureKey>>(key)) {
                    this.closures.append(key);
                }
            }
        }
    }

    retained(): borrow<Retained, this> {
        return this.selection;
    }

    private slot(this: mut<Uses>, rows: BodyRows, id: SlotId): void {
        this.slots.replace(id.position, 1);
        this.scopes.replace(rows.slots.at(id).scope.position, 1);
    }

    private filled(this: mut<Uses>, rows: BodyRows, operation: Operation): void {
        const result = resultOf(operation);
        if (result !== null) {
            this.slot(rows, result);
        }
    }

    private slotRun(this: mut<Uses>, rows: BodyRows, run: Run<Slot, BodyPool>): void {
        for (let i: uint32 = 0; i < run.count; i += 1) {
            this.slot(rows, rows.pool.at(run, i));
        }
    }

    private value(this: mut<Uses>, rows: BodyRows, value: Taken): void {
        if (is<Id<Constant>>(value)) {
            this.constants.append(value);
        } else {
            this.slot(rows, value);
        }
    }

    private values(this: mut<Uses>, rows: BodyRows, run: Run<Taken, BodyPool>): void {
        for (let i: uint32 = 0; i < run.count; i += 1) {
            const id = rows.pool.at(run, i);
            this.taken.replace(id.position, 1);
            this.value(rows, rows.taken.at(id));
        }
    }

    private step(this: mut<Uses>, rows: BodyRows, id: Id<Step>): void {
        this.steps.replace(id.position, 1);
        const step = rows.steps.at(id);
        if (is<ElementStep>(step)) {
            this.value(rows, step.index);
        } else if (is<SharedStep>(step)) {
            for (let i: uint32 = 0; i < step.fields.count; i += 1) {
                this.members.replace(rows.pool.at(step.fields, i).position, 1);
            }
        }
    }

    private place(this: mut<Uses>, rows: BodyRows, id: PlaceId): void {
        if (this.places.at(id.position) !== 0) {
            return;
        }
        this.places.replace(id.position, 1);
        const place = rows.places.at(id);
        const root = place.root;
        if (is<Id<Slot>>(root)) {
            this.slot(rows, root);
        }
        for (let i: uint32 = 0; i < place.steps.count; i += 1) {
            this.step(rows, rows.pool.at(place.steps, i));
        }
    }

    private operand(this: mut<Uses>, rows: BodyRows, value: Operand): void {
        if (is<Id<Constant>>(value)) {
            this.constants.append(value);
        } else {
            this.place(rows, value);
        }
    }

    private transfer(this: mut<Uses>, rows: BodyRows, op: Transfer): void {
        if (is<Unpin>(op)) {
            this.value(rows, op.pin);
        } else if (is<Copy>(op)) {
            this.moved(rows, op.result, op.place);
        } else if (is<Move>(op)) {
            this.moved(rows, op.result, op.place);
        } else if (is<Borrow>(op)) {
            this.moved(rows, op.result, op.place);
        } else if (is<Pin>(op)) {
            this.moved(rows, op.result, op.place);
        } else {
            this.place(rows, op.place);
            this.value(rows, op.value);
        }
    }

    private moved(this: mut<Uses>, rows: BodyRows, result: SlotId, place: PlaceId): void {
        this.slot(rows, result);
        this.place(rows, place);
    }

    private pair(this: mut<Uses>, rows: BodyRows, left: Operand, right: Operand): void {
        this.operand(rows, left);
        this.operand(rows, right);
    }

    private compute(this: mut<Uses>, rows: BodyRows, op: Compute): void {
        if (is<Bound>(op)) {
            this.pair(rows, op.index, op.length);
            return;
        }
        this.filled(rows, op);
        if (is<Arithmetic>(op)) {
            this.pair(rows, op.left, op.right);
        } else if (is<Compare>(op)) {
            this.pair(rows, op.left, op.right);
        } else if (is<Unary>(op)) {
            this.operand(rows, op.operand);
        } else if (is<Not>(op)) {
            this.operand(rows, op.operand);
        } else if (is<Convert>(op)) {
            this.operand(rows, op.operand);
        } else if (is<OpenCompute>(op)) {
            const right = op.right;
            if (right === null) {
                this.operand(rows, op.left);
            } else {
                this.pair(rows, op.left, right);
            }
        } else if (is<Test>(op)) {
            this.place(rows, op.place);
        }
    }

    private capture(this: mut<Uses>, rows: BodyRows, id: Id<Capture>): void {
        this.captures.replace(id.position, 1);
        const capture = rows.captures.at(id);
        this.slot(rows, capture.value);
        this.place(rows, capture.source);
    }

    private build(this: mut<Uses>, rows: BodyRows, op: Build): void {
        if (is<Complete>(op)) {
            this.slot(rows, op.object);
            return;
        }
        this.filled(rows, op);
        if (is<ArrayBuild>(op)) {
            this.values(rows, op.elements);
        } else if (is<Join>(op)) {
            this.values(rows, op.parts);
        } else if (is<ClosureBuild>(op)) {
            this.closures.append(op.body);
            for (let i: uint32 = 0; i < op.captures.count; i += 1) {
                this.capture(rows, rows.pool.at(op.captures, i));
            }
        } else if (is<InterfaceBuild>(op)) {
            this.slot(rows, op.value);
        } else if (is<Widen>(op)) {
            this.value(rows, op.value);
        }
    }

    private parts(this: mut<Uses>, rows: BodyRows, op: Parts): void {
        this.slot(rows, partsOf(op));
        if (is<Unpack>(op)) {
            this.slotRun(rows, op.parts);
            return;
        }
        if (is<Split>(op)) {
            this.operand(rows, op.at);
            this.slot(rows, op.first);
            this.slot(rows, op.second);
            return;
        }
        const count = op.count;
        if (count !== null) {
            this.slot(rows, count);
        }
        for (let i: uint32 = 0; i < op.named.count; i += 1) {
            const id = rows.pool.at(op.named, i);
            this.elements.replace(id.position, 1);
            this.slot(rows, rows.elements.at(id).slot);
        }
        const skipped = op.others.skipped;
        if (skipped !== null) {
            this.slot(rows, skipped);
        }
        const tail = op.others.tail;
        if (tail !== null) {
            this.slot(rows, tail);
        }
    }

    private call(this: mut<Uses>, rows: BodyRows, op: Call): void {
        const target = op.target;
        if (is<ValueTarget>(target)) {
            this.value(rows, target.callee);
            const known = target.known;
            if (is<Id<ClosureKey>>(known)) {
                this.closures.append(known);
            }
        }
        this.values(rows, op.inputs);
        this.filled(rows, op);
    }

    private exit(this: mut<Uses>, rows: BodyRows, exit: Exit): void {
        if (is<ReturnExit>(exit)) {
            const value = exit.value;
            if (value !== null) {
                this.slot(rows, value);
            }
        } else if (is<ThrowExit>(exit)) {
            this.value(rows, exit.error);
        } else if (is<BreakExit>(exit)) {
            this.loops.replace(exit.loop.position, 1);
        } else if (is<ContinueExit>(exit)) {
            this.loops.replace(exit.loop.position, 1);
        }
    }

    private control(this: mut<Uses>, rows: BodyRows, op: Control): void {
        if (is<Scope>(op)) {
            this.scopes.replace(op.mark.position, 1);
        } else if (is<Choose>(op)) {
            this.operand(rows, op.test);
        } else if (is<Loop>(op)) {
            this.loops.replace(op.mark.position, 1);
        } else if (is<Leave>(op)) {
            this.exit(rows, op.exit);
        } else if (is<Yield>(op)) {
            this.value(rows, op.value);
        } else if (is<Background>(op)) {
            this.value(rows, op.value);
        } else if (is<Await>(op)) {
            this.value(rows, op.task);
            this.filled(rows, op);
        } else if (is<Advance>(op)) {
            this.slot(rows, op.source);
            this.filled(rows, op);
        } else if (is<Protect>(op)) {
            const finalizer = op.finalizer;
            if (finalizer !== null) {
                this.slot(rows, finalizer.pending);
            }
        }
    }

    private operation(this: mut<Uses>, rows: BodyRows, op: Operation): void {
        if (is<Transfer>(op)) {
            this.transfer(rows, op);
        } else if (is<Compute>(op)) {
            this.compute(rows, op);
        } else if (is<Build>(op)) {
            this.build(rows, op);
        } else if (is<Parts>(op)) {
            this.parts(rows, op);
        } else if (is<Call>(op)) {
            this.call(rows, op);
        } else {
            this.control(rows, op);
        }
    }
}

function filled(marks: Uint32Vector): boolean {
    for (let row: uint32 = 0; row < marks.count(); row += 1) {
        if (marks.at(row) === 0) {
            return false;
        }
    }
    return true;
}

// Whether each row of the body is used.
export function keepsPositions(uses: Uses): boolean {
    return uses.retained().complete() && filled(uses.slots) && filled(uses.steps);
}

export function complete(uses: Uses): boolean {
    return (
        keepsPositions(uses) &&
        filled(uses.members) &&
        filled(uses.places) &&
        filled(uses.taken) &&
        filled(uses.captures) &&
        filled(uses.elements) &&
        filled(uses.scopes) &&
        filled(uses.loops)
    );
}
