import type { BodyRows } from "@core/bodies/body";
import type { Verified } from "@core/bodies/verified";
import { Pin, Unpin } from "@core/operations/transfer";
import { openStorage, closeStorage } from "./releases/ending.js";
import { Complete } from "@core/operations/build";
import { Call } from "@core/operations/call";
import { Choose, Leave, Loop, Protect, Scope, ThrowExit } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import type { Block } from "@core/storage/block";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf, unsupported } from "@program/targets/refusal";
import type { Routine } from "../tree/routine.js";
import { Try, Catch, Guard, Finalize, Raise, Unreachable, Else, End, If, Jump, Label, Line } from "../tree/statement.js";
import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { Unpack } from "@core/operations/parts";
import { unpack } from "./operations/parts.js";
import type { Finalizers } from "./control/finalizer.js";
import { call } from "./operations/call.js";
import { transfer } from "./operations/transfer.js";
import { operand } from "./slots/operand.js";

function write(program: Program, code: Verified, id: OperationId, routine: mut<Routine>, guards: mut<Finalizers>): Refusal | null {
    const row = code.body.rows.operations.at(id);
    const operation = row.operation;
    if (is<Complete>(operation) || is<Pin>(operation) || is<Unpin>(operation)) return null;
    const rows: borrow<BodyRows> = code.body.rows;
    const site = program.site(row.origin);
    const path = program.rows.modules.at(site.module).path;
    const line = program.position(site.module, site.start).line;
    if (path.contains('"') || path.contains("\n") || path.contains("\r") || line >= 16707565) {
        return unsupported("CSHARP", "source location outside #line syntax", siteOf(program, row.origin));
    }
    routine.statements.add(new Line(path, line + 1));
    if (is<Scope>(operation)) {
        const storage = openStorage(routine, operation.mark.position);
        const refused = writeStatements(program, code, operation.body, routine, guards);
        if (storage) closeStorage(routine, operation.mark.position);
        return refused;
    }
    if (is<Choose>(operation)) {
        const test = operand(program, rows, operation.test);
        if (test === null) return unsupported("CSHARP", "branch operand", siteOf(program, row.origin));
        routine.statements.add(new If(move(test)));
        const yes = writeStatements(program, code, operation.yes, routine, guards);
        if (yes !== null) return yes;
        routine.statements.add(new Else());
        const no = writeStatements(program, code, operation.no, routine, guards);
        routine.statements.add(new End());
        return no;
    }
    if (is<Loop>(operation)) {
        const id = operation.mark.position;
        routine.statements.add(new Label(id, "test"));
        const body = writeStatements(program, code, operation.body, routine, guards);
        if (body !== null) return body;
        routine.statements.add(new Label(id, "step"));
        const step = writeStatements(program, code, operation.step, routine, guards);
        routine.statements.add(new Jump(new Label(id, "test")));
        routine.statements.add(new Label(id, "done"));
        return step;
    }
    if (is<Leave>(operation)) {
        const exit = operation.exit;
        if (is<ThrowExit>(exit)) {
            const error = exit.error;
            if (!is<Id<Slot>>(error)) return unsupported("CSHARP", "constant error", siteOf(program, row.origin));
            routine.statements.add(new Raise(error.position));
        } else guards.leave(code, id, operation, routine);
        return null;
    }
    if (is<Protect>(operation)) return protect(program, code, id, routine, guards);
    if (is<Unpack>(operation)) {
        unpack(rows, operation, routine);
        return null;
    }
    const result = is<Call>(operation) ? call(program, rows, operation) : transfer(program, rows, operation);
    if (result === null) return unsupported("CSHARP", "operation outside scalar emission", siteOf(program, row.origin));
    routine.statements.add(move(result));
    return null;
}

export function writeStatements(program: Program, code: Verified, block: Block, routine: mut<Routine>, guards: mut<Finalizers>): Refusal | null {
    for (let i: uint32 = 0; i < block.count; i += 1) {
        const id = code.body.rows.operation(block, i);
        if (!code.reached(id)) continue;
        const invalid = write(program, code, id, routine, guards);
        if (invalid !== null) return invalid;
        if (!code.facts.operations.at(id).completes) {
            const row = code.body.rows.operations.at(id).operation;
            if (!is<Leave>(row)) routine.statements.add(new Unreachable());
            break;
        }
    }
    return null;
}

function protect(program: Program, code: Verified, id: OperationId, routine: mut<Routine>, guards: mut<Finalizers>): Refusal | null {
    const row = code.body.rows.operations.at(id).operation;
    if (!is<Protect>(row)) throw new Error("Expected Protect");
    const handler = row.handler;
    const finalizer = row.finalizer;
    if (finalizer !== null) {
        routine.statements.add(new Guard(id.position));
        guards.open(id);
    }
    if (handler !== null) routine.statements.add(new Try());
    const body = writeStatements(program, code, row.body, routine, guards);
    if (body !== null) return body;
    if (handler !== null) {
        routine.statements.add(new Catch(handler.error.position));
        const invalid = writeStatements(program, code, handler.body, routine, guards);
        if (invalid !== null) return invalid;
        routine.statements.add(new End());
    }
    if (finalizer !== null) {
        guards.close();
        routine.statements.add(new Finalize(id.position));
        const invalid = writeStatements(program, code, finalizer.body, routine, guards);
        if (invalid !== null) return invalid;
        guards.resume(code, id, routine);
    }
    return null;
}
