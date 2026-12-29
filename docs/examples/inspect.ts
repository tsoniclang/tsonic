// Reads a checked program: which function lends which place to another one for change.
import { Id } from "../../compilers/shared/src/base/identity/id.js";
import type { BodyRows } from "../../compilers/shared/src/core/bodies/body.js";
import { Call } from "../../compilers/shared/src/core/operations/call.js";
import type { InstanceKey } from "../../compilers/shared/src/core/storage/key.js";
import type { OperationRow } from "../../compilers/shared/src/core/operations/operation.js";
import type { Origin } from "../../compilers/shared/src/core/storage/origin.js";
import type { Taken } from "../../compilers/shared/src/core/storage/place.js";
import type { Slot, SlotId } from "../../compilers/shared/src/core/storage/slot.js";
import { Borrow } from "../../compilers/shared/src/core/operations/transfer.js";
import { is, move, type mut, type uint32 } from "../../compilers/shared/src/platform/core.js";
import { appendRow, createList, type List } from "../../compilers/shared/src/platform/list.js";
import type { Program } from "../../compilers/shared/src/program/rows/program.js";
import { mutablePassing } from "../../compilers/shared/src/types/rows/type-rows.js";

class Loan {
    readonly from: string;
    readonly to: string;
    readonly module: uint32;
    readonly start: uint32;
    readonly end: uint32;

    constructor(program: Program, from: string, to: string, origin: Origin) {
        const site = program.site(origin);
        this.from = from;
        this.to = to;
        this.module = site.module.position;
        this.start = site.start;
        this.end = site.end;
    }
}

export function functionNames(program: Program): List<string> {
    let result = createList<string>();
    for (let position: uint32 = 0; position < program.rows.instances.count(); position += 1) {
        appendRow(result, program.rows.instances.at(new Id<InstanceKey>(position)).name);
    }
    return move(result);
}

// Where the loan for change in this slot was made, or null if the slot holds something else.
function lent(rows: BodyRows, slot: SlotId): Origin | null {
    for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
        const row = rows.operations.at(new Id<OperationRow>(position));
        const operation = row.operation;
        if (is<Borrow>(operation) && operation.result.same(slot)) {
            return operation.access.same(mutablePassing) ? row.origin : null;
        }
    }
    return null;
}

function called(result: mut<List<Loan>>, program: Program, caller: string, rows: BodyRows, call: Call): void {
    const target = call.target;
    if (!is<Id<InstanceKey>>(target)) {
        return;
    }
    for (let position: uint32 = 0; position < call.inputs.count; position += 1) {
        const input: Taken = rows.taken.at(rows.pool.at(call.inputs, position));
        if (!is<Id<Slot>>(input)) {
            continue;
        }
        const origin = lent(rows, input);
        if (origin !== null) {
            appendRow(result, new Loan(program, caller, program.rows.instances.at(target).name, origin));
        }
    }
}

function bodyOf(result: mut<List<Loan>>, program: Program, caller: string, rows: BodyRows): void {
    for (let position: uint32 = 0; position < rows.operations.count(); position += 1) {
        const operation = rows.operations.at(new Id<OperationRow>(position)).operation;
        if (is<Call>(operation)) {
            called(result, program, caller, rows, operation);
        }
    }
}

export function changedArguments(program: Program): List<Loan> {
    let result = createList<Loan>();
    for (let position: uint32 = 0; position < program.rows.instances.count(); position += 1) {
        const caller = program.rows.instances.at(new Id<InstanceKey>(position));
        bodyOf(result, program, caller.name, caller.code.body.rows);
    }
    return move(result);
}
