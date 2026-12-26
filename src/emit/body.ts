import type { BodyRows } from "@core/bodies/body";
import type { Verified } from "@core/bodies/verified";
import { Complete } from "@core/operations/build";
import { Call } from "@core/operations/call";
import { Choose, Leave, Loop, Scope } from "@core/operations/control";
import type { OperationRow } from "@core/operations/operation";
import type { Block } from "@core/storage/block";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf, unsupported } from "@program/targets/refusal";
import type { Routine } from "../tree/routine.js";
import { Else, End, If, Jump, Label, Line } from "../tree/statement.js";
import { jump } from "./control/jump.js";
import { call } from "./operations/call.js";
import { transfer } from "./operations/transfer.js";
import { operand } from "./slots/operand.js";

function write(program: Program, code: Verified, row: OperationRow, routine: mut<Routine>): Refusal | null {
    const operation = row.operation;
    if (is<Complete>(operation)) return null;
    const rows: borrow<BodyRows> = code.body.rows;
    const site = program.site(row.origin);
    const path = program.rows.modules.at(site.module).path;
    const line = program.position(site.module, site.start).line;
    if (path.contains('"') || path.contains("\n") || path.contains("\r") || line >= 16707565) {
        return unsupported("CSHARP", "source location outside #line syntax", siteOf(program, row.origin));
    }
    routine.statements.add(new Line(path, line + 1));
    if (is<Scope>(operation)) return writeStatements(program, code, operation.body, routine);
    if (is<Choose>(operation)) {
        const test = operand(program, rows, operation.test);
        if (test === null) return unsupported("CSHARP", "branch operand", siteOf(program, row.origin));
        routine.statements.add(new If(move(test)));
        const yes = writeStatements(program, code, operation.yes, routine);
        if (yes !== null) return yes;
        routine.statements.add(new Else());
        const no = writeStatements(program, code, operation.no, routine);
        routine.statements.add(new End());
        return no;
    }
    if (is<Loop>(operation)) {
        const id = operation.mark.position;
        routine.statements.add(new Label(id, "test"));
        const body = writeStatements(program, code, operation.body, routine);
        if (body !== null) return body;
        routine.statements.add(new Label(id, "step"));
        const step = writeStatements(program, code, operation.step, routine);
        routine.statements.add(new Jump(new Label(id, "test")));
        routine.statements.add(new Label(id, "done"));
        return step;
    }
    if (is<Leave>(operation)) {
        const leave = jump(operation.exit);
        if (leave === null) return unsupported("CSHARP", "throw", siteOf(program, row.origin));
        routine.statements.add(leave);
        return null;
    }
    const result = is<Call>(operation) ? call(program, rows, operation) : transfer(program, rows, operation);
    if (result === null) return unsupported("CSHARP", "operation outside scalar emission", siteOf(program, row.origin));
    routine.statements.add(move(result));
    return null;
}

export function writeStatements(program: Program, code: Verified, block: Block, routine: mut<Routine>): Refusal | null {
    for (let i: uint32 = 0; i < block.count; i += 1) {
        const id = code.body.rows.operation(block, i);
        if (!code.reached(id)) continue;
        const invalid = write(program, code, code.body.rows.operations.at(id), routine);
        if (invalid !== null) return invalid;
    }
    return null;
}
