import { wayLeft } from "@core/bodies/edge";
import type { Verified } from "@core/bodies/verified";
import { Leave, ThrowExit } from "@core/operations/control";
import type { OperationId, Operation } from "@core/operations/operation";
import { Id } from "@base/identity/id";
import { type Slot, isTemporary, isResult } from "@core/storage/slot";
import { Reference } from "../../tree/expression.js";
import { Assign, Line, type Statement, Goto, Label, giveResult, Return, End, Passage, Resume, When } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";
import { jump } from "./jump.js";

// The result still belongs to the root scope until all cleanups succeed.
function installation(row: Statement, slot: uint32): boolean {
    if (!is<Assign>(row) || row.bind || !row.install) return false;
    const target: borrow<Reference | null> = row.target;
    return target !== null && !target.constant && target.slot === slot && target.fields.count === 0 && !target.address;
}

function forward(code: Verified, routine: mut<Routine>, slot: uint32): void {
    if (routine.outcome !== null || routine.iterator || !routine.slots[slot].type.union) return;
    let n = routine.statements.count;
    while (n !== 0 && is<Line>(routine.statements[n - 1])) n -= 1;
    if (n < 2) return;
    let producer = n - 1;
    while (producer !== 0 && is<Line>(routine.statements[producer - 1])) producer -= 1;
    if (producer === 0) return;
    const last: borrow<Statement> = routine.statements[n - 1];
    if (!installation(last, slot) || !is<Assign>(last) || !is<Reference>(last.value)) return;
    const read: borrow<Reference> = last.value;
    if (!read.take || read.lend || read.retain || read.address || read.constant || read.fields.count !== 0 || read.materialize !== null || read.arm !== null) return;
    const source = read.slot;
    if (!installation(routine.statements[producer - 1], source)) return;
    const from = code.body.rows.slots.at(new Id<Slot>(source));
    const to = code.body.rows.slots.at(new Id<Slot>(slot));
    if (!isTemporary(from) || !isResult(to) || !from.type.same(to.type)) return;
    if (routine.slots[source].captured || routine.slots[source].mode !== "" || routine.lent.has(source)) return;
    routine.statements.remove(n - 1);
    redirect(routine.statements[producer - 1], slot);
}

function redirect(row: mut<Statement>, slot: uint32): void {
    if (is<Assign>(row)) row.target = new Reference(slot);
}

// A leave passes only through the finalizers recorded for its edge.
export class Finalizers {
    private guards: OperationId[];
    constructor() { this.guards = []; }

    open(this: mut<Finalizers>, id: OperationId): void { this.guards.add(id); }
    close(this: mut<Finalizers>): void { this.guards.pop(); }

    leave(code: Verified, id: OperationId, row: Leave, routine: mut<Routine>): void {
        let depth = this.guards.count;
        while (depth !== 0) {
            depth -= 1;
            const guard = this.guards[depth];
            const run = code.facts.operations.at(guard).continuations;
            for (let i: uint32 = 0; i < run.count; i += 1) {
                const edge = code.facts.continuations.at(code.facts.pool.at(run, i)).edge;
                if (edge.way.same(wayLeft) && edge.operation.same(id)) {
                    routine.statements.add(new Passage(guard.position, id.position));
                    return;
                }
            }
        }
        const result = jump(row.exit);
        if (result === null) throw new Error("A throw needs the error operand");
        if (is<Return>(result)) {
            const slot = result.slot;
            if (slot !== null && routine.slots[slot].type.storage()) {
                forward(code, routine, slot);
                routine.returns.add(slot);
                routine.statements.add(new Goto(new Label(slot, giveResult)));
                return;
            }
        }
        routine.statements.add(result);
    }

    resume(code: Verified, guard: OperationId, routine: mut<Routine>): void {
        routine.statements.add(new Resume(guard.position));
        const run = code.facts.operations.at(guard).continuations;
        for (let i: uint32 = 0; i < run.count; i += 1) {
            const edge = code.facts.continuations.at(code.facts.pool.at(run, i)).edge;
            if (!edge.way.same(wayLeft)) continue;
            const row: borrow<Operation> = code.body.rows.operations.at(edge.operation).operation;
            if (!is<Leave>(row) || is<ThrowExit>(row.exit)) continue;
            routine.statements.add(new When(new Passage(guard.position, edge.operation.position)));
            this.leave(code, edge.operation, row, routine);
            routine.statements.add(new End());
        }
    }
}
