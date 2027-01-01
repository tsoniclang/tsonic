import { Id } from "../../base/identity/id.js";
import {
    type owned,
    type borrow,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List } from "../../platform/list.js";
import {
    mutablePassing,
    ownedPassing,
    type PassingMode,
    readPassing,
    type TypeId,
} from "../../types/rows/type-rows.js";
import { ArrayBuild, ClosureBuild, Complete, InterfaceBuild, Widen } from "../operations/build.js";
import { Call } from "../operations/call.js";
import { Background, Leave, ReturnExit } from "../operations/control.js";
import type { Operation, OperationId, OperationRow } from "../operations/operation.js";
import type { Parts } from "../operations/parts.js";
import { Borrow, Move, Pin, Write } from "../operations/transfer.js";
import type { ConstantId } from "../storage/constant.js";
import type { ModuleConstantId } from "../storage/key.js";
import { type PlaceId, type Taken } from "../storage/place.js";
import { type Slot, type SlotId } from "../storage/slot.js";
import type { Body } from "./body.js";
import {
    type InputSink,
    partSlots,
    resultOf,
    returnedTo,
    type SlotInput,
    visitIndices,
    visitInputs,
} from "./inputs.js";
import { type ActionId, EndRemaining, Lose, RunEnd, type Work } from "./release.js";
import {
    Callee,
    type Facts,
    None,
    type Recipient,
    type Subject,
    Thread,
    type UseAction,
    useChange,
    useEnd,
    useLend,
    usePut,
    useRead,
    useTake,
} from "./verified.js";
import { Value } from "./ways.js";

// The operation fixes the access. Loan analysis supplies support and duration for this occurrence.
export class OperandUse implements ImplicitlyCopyable {
    readonly action: UseAction;
    readonly subject: Subject;
    readonly recipient: Recipient;
    readonly access: PassingMode;

    constructor(action: UseAction, subject: Subject, recipient: owned<Recipient>, access: PassingMode) {
        this.action = action;
        this.subject = subject;
        this.recipient = move(recipient);
        this.access = access;
    }
}

function receiver(op: Operation | null): Recipient {
    if (is<Write>(op)) {
        return op.place;
    }
    if (is<Call>(op)) {
        return new Callee();
    }
    if (is<Background>(op)) {
        return new Thread();
    }
    if (is<ArrayBuild>(op)) {
        return op.result;
    }
    if (is<ClosureBuild>(op)) {
        return op.result;
    }
    if (is<InterfaceBuild>(op)) {
        return op.result;
    }
    if (is<Widen>(op)) {
        return op.result;
    }
    return new None();
}

class Accesses implements InputSink {
    rows: mut<List<OperandUse>, rows>;
    private readonly body: borrow<Body, body>;
    private readonly op: Operation | null;

    constructor(body: Body, op: Operation | null, rows: mut<List<OperandUse>>) {
        this.rows = rows;
        this.body = body;
        this.op = op;
    }

    private operand(this: mut<Accesses>, id: Taken, take: boolean): void {
        if (!take) {
            appendRow(this.rows, new OperandUse(useRead, id, new None(), readPassing));
            return;
        }
        const access = is<Id<Slot>>(id) ? this.body.slot(id).content : ownedPassing;
        appendRow(this.rows, new OperandUse(useTake, id, receiver(this.op), access));
    }

    input(this: mut<Accesses>, value: SlotInput): void {
        // The root is already part of the subject of path().
        if (value.place !== null) {
            return;
        }
        if (is<Complete>(this.op)) {
            appendRow(this.rows, new OperandUse(useChange, value.slot, new None(), mutablePassing));
        } else {
            this.operand(value.slot, value.taken);
        }
    }

    constant(this: mut<Accesses>, id: ConstantId, take: boolean): void {
        this.operand(id, take);
    }
    global(this: mut<Accesses>, _id: ModuleConstantId): void {}

    path(this: mut<Accesses>, id: PlaceId): void {
        const op = this.op;
        if (is<Write>(op)) {
            return;
        }
        if (is<Borrow>(op)) {
            appendRow(this.rows, new OperandUse(useLend, id, op.result, op.access));
        } else if (is<Pin>(op)) {
            appendRow(this.rows, new OperandUse(useLend, id, op.result, readPassing));
        } else if (is<Move>(op)) {
            appendRow(this.rows, new OperandUse(useTake, id, op.result, this.body.slot(op.result).content));
        } else {
            appendRow(this.rows, new OperandUse(useRead, id, new None(), readPassing));
        }
    }

    private put(this: mut<Accesses>, slot: SlotId): void {
        appendRow(this.rows, new OperandUse(usePut, slot, new None(), this.body.slot(slot).content));
    }

    outputs(this: mut<Accesses>, row: OperationRow): void {
        const op = row.operation;
        if (is<Leave>(op)) {
            // Only the pending return acquires the slot. A displaced return still needs its Lose.
            const exit = op.exit;
            if (is<ReturnExit>(exit) && exit.value !== null) {
                this.operand(exit.value, true);
            }
        } else if (is<Write>(op)) {
            const root = this.body.place(op.place);
            const slot = root.root;
            const access = is<Id<Slot>>(slot) && root.steps.count === 0 ? this.body.slot(slot).content : ownedPassing;
            appendRow(this.rows, new OperandUse(usePut, op.place, new None(), access));
        } else if (is<Parts>(op)) {
            const parts = partSlots(this.body, op);
            for (let i: uint32 = 0; i < parts.count(); i += 1) {
                this.put(parts.at(i));
            }
        } else {
            const back = returnedTo(row.operation);
            if (back !== null) {
                this.put(back);
            }
            const result = resultOf(row.operation);
            if (result !== null) {
                this.put(result);
            }
        }
    }
}

export function orderedUses(body: Body, id: OperationId): List<OperandUse> {
    const row = body.row(id);
    let uses = createList<OperandUse>();
    let out = new Accesses(body, row.operation, uses);
    visitInputs(out, body.rows, row.operation);
    out.outputs(row);
    return move(uses);
}

// The generated paths used before installation have only field steps.
export function endUses(place: PlaceId): List<OperandUse> {
    let uses = createList<OperandUse>();
    appendRow(uses, new OperandUse(useEnd, place, new None(), ownedPassing));
    return move(uses);
}

export function endType(body: Body, facts: Facts, work: Work): TypeId | null {
    if (is<RunEnd>(work)) {
        return body.place(facts.releases.at(work.step).place).type;
    }
    if (is<EndRemaining>(work)) {
        return body.slot(facts.parts.at(work.parts).source).type;
    }
    if (!is<Lose>(work)) {
        return null;
    }
    const lost = work.result;
    return is<Value>(lost) && lost.mode.owned() ? lost.type : null;
}

// Write already names the Put performed by Install. Select reads only a presence flag.
export function orderedActionUses(body: Body, facts: Facts, id: ActionId): List<OperandUse> {
    const work = facts.actions.at(id).work;
    if (is<RunEnd>(work)) {
        const place = facts.releases.at(work.step).place;
        if (body.place(place).steps.count === 0) {
            return endUses(place);
        }
    }
    let uses = createList<OperandUse>();
    let out = new Accesses(body, null, uses);
    if (is<RunEnd>(work)) {
        const place = facts.releases.at(work.step).place;
        visitIndices(out, body.rows, place);
        appendRow(out.rows, new OperandUse(useEnd, place, new None(), ownedPassing));
    } else if (is<EndRemaining>(work)) {
        const slot = facts.parts.at(work.parts).source;
        appendRow(out.rows, new OperandUse(useEnd, slot, new None(), body.slot(slot).content));
    } else if (is<Lose>(work)) {
        const lost = work.result;
        if (is<Value>(lost)) {
            appendRow(out.rows, new OperandUse(useEnd, lost.slot, new None(), lost.mode));
        }
    }
    return move(uses);
}
