import { bindRead } from "./slots/lending.js";
import { catchForm } from "@program/targets/regions";
import { Start, Yield, Advance, Await, Background } from "@core/operations/control";
import { suspend, request } from "./control/suspend.js";
import type { BodyRows } from "@core/bodies/body";
import type { Verified } from "@core/bodies/verified";
import { Pin, Unpin } from "@core/operations/transfer";
import { openStorage, closeStorage } from "./releases/ending.js";
import { array } from "./values/array.js";
import { bound, split } from "./operations/list.js";
import { Split } from "@core/operations/split";
import { Bound } from "@core/operations/compute";
import { environment } from "./types/environment.js";
import { view } from "./values/view.js";
import { InterfaceBuild, ClosureBuild, ArrayBuild, ArrayFill, Complete } from "@core/operations/build";
import { Call, SlotTarget } from "@core/operations/call";
import { Choose, Leave, Loop, Protect, Scope, ThrowExit } from "@core/operations/control";
import type { OperationId, Operation, OperationRow } from "@core/operations/operation";
import type { Block } from "@core/storage/block";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf, unsupported } from "@program/targets/refusal";
import type { Routine } from "../tree/routine.js";
import { Return, Try, Catch, Guard, Finalize, Raise, Unreachable, Else, End, If, Goto, Label, loopTest, loopStep, loopDone, giveResult, Line } from "../tree/statement.js";
import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { UnpackList, Unpack } from "@core/operations/parts";
import { unpackList, unpack } from "./operations/parts.js";
import { rootScope, type ScopeId } from "@core/storage/marks";
import { wayEnded, wayCompleted, wayLeft, wayYes, wayNo, wayFailed } from "@core/bodies/edge";
import type { Frame } from "./frame/frame.js";
import { restoreCases } from "./control/scope.js";
import { append } from "./slots/append.js";
import { declare } from "./releases/flags.js";
import { propagate } from "./releases/release.js";
import { previous, edge, handler, needsHandler } from "./releases/handler.js";
import { Cleanup, ReceiveItem, EndCondition } from "../tree/statement.js";
import { call } from "./operations/call.js";
import { transfer } from "./operations/transfer.js";
import { operand } from "./slots/operand.js";

function write(id: OperationId, routine: mut<Routine>, frame: mut<Frame>, guarded: boolean): Refusal | null {
    const program: borrow<Program> = frame.plan.program;
    const code: borrow<Verified> = frame.plan.code;
    const row: borrow<OperationRow> = code.body.rows.operations.at(id);
    const operation: borrow<Operation> = row.operation;
    if (is<Complete>(operation) || is<Pin>(operation) || is<Unpin>(operation)) return null;
    const rows: borrow<BodyRows> = code.body.rows;
    const site = program.site(row.origin);
    const module = program.rows.modules.at(site.module);
    const root = frame.plan.sourceRoot;
    const path = module.language() || root.isEmpty ? "" : module.path.startsWith("/") ? module.path : root + module.path;
    const line: uint32 = module.language() ? 0 : program.position(site.module, site.start).line;
    if (path.contains('"') || path.contains("\n") || path.contains("\r") || line >= 16707565) {
        return unsupported("CSHARP", "source location outside #line syntax", siteOf(program, row.origin));
    }
    routine.statements.add(new Line(path, line + 1));
    if (is<Scope>(operation)) return scope(frame, operation.mark, operation.body, routine);
    if (is<Choose>(operation)) {
        const other = operation.no;
        const test = operand(frame.plan.shapes, rows, operation.test);
        if (test === null) return unsupported("CSHARP", "branch operand", siteOf(program, row.origin));
        append(frame.plan.nesting, routine, new If(move(test)));
        edge(frame, id, wayYes, routine);
        const yes = writeStatements(frame, operation.yes, routine);
        if (yes !== null) return yes;
        routine.statements.add(new Else());
        edge(frame, id, wayNo, routine);
        const no = writeStatements(frame, other, routine);
        routine.statements.add(new End());
        return no;
    }
    if (is<Advance>(operation)) return advance(frame, id, operation, routine, guarded);
    if (is<Loop>(operation)) {
        const next = operation.step;
        const id = operation.mark.position;
        routine.statements.add(new Label(id, loopTest));
        const body = writeStatements(frame, operation.body, routine);
        if (body !== null) return body;
        routine.statements.add(new Label(id, loopStep));
        const step = writeStatements(frame, next, routine);
        routine.statements.add(new Goto(new Label(id, loopTest)));
        routine.statements.add(new Label(id, loopDone));
        return step;
    }
    if (is<Leave>(operation)) {
        edge(frame, id, wayLeft, routine);
        const exit = operation.exit;
        if (is<ThrowExit>(exit)) {
            const error = exit.error;
            if (!is<Id<Slot>>(error)) return unsupported("CSHARP", "constant error", siteOf(program, row.origin));
            routine.statements.add(new Raise(error.position));
        } else frame.guards.leave(code, id, operation, routine);
        return null;
    }
    if (is<Protect>(operation)) return protect(id, routine, frame);
    return data(id, routine, frame);
}

function advance(frame: mut<Frame>, id: OperationId, operation: Advance, routine: mut<Routine>, guarded: boolean): Refusal | null {
    request(frame, id, operation, routine, guarded);
    edge(frame, id, wayEnded, routine);
    const refused = writeStatements(frame, operation.end, routine);
    if (refused !== null) return refused;
    routine.statements.add(new End());
    const result = operation.result.position;
    routine.statements.add(new ReceiveItem(operation.sequence.position, result, routine.slots[result].type.storage(), operation.waits));
    return null;
}

function data(id: OperationId, routine: mut<Routine>, frame: Frame): Refusal | null {
    const program: borrow<Program> = frame.plan.program;
    const rows: borrow<BodyRows> = frame.plan.code.body.rows;
    const row: borrow<OperationRow> = rows.operations.at(id);
    const operation: borrow<Operation> = row.operation;
    if (is<Call>(operation) && is<SlotTarget>(operation.target)) {
        const receiver = rows.taken.at(rows.pool.at(operation.inputs, 0));
        // All inputs have already been evaluated. The closed program has
        // no possible receiver and thus no callable signature to invent.
        if (is<Id<Slot>>(receiver) && !frame.plan.choices.deliveries.has(rows.slots.at(receiver).type.position)) {
            routine.statements.add(new Unreachable());
            return null;
        }
    }
    if (is<Await | Background | Start | Yield>(operation)) {
        if (suspend(frame, id, operation, routine)) return null;
        return unsupported("CSHARP", "suspension operand", siteOf(program, row.origin));
    }
    if (is<InterfaceBuild>(operation)) {
        if (view(frame.plan, operation, routine)) return null;
        return unsupported("CSHARP", "interface ownership or receiver storage", siteOf(program, row.origin));
    }
    if (is<ClosureBuild>(operation)) {
        environment(frame.plan, id, operation, routine);
        return null;
    }
    if (is<ArrayBuild>(operation) || is<ArrayFill>(operation)) {
        if (array(frame.plan.shapes, rows, operation, routine)) return null;
        return unsupported("CSHARP", "array construction", siteOf(program, row.origin));
    }
    if (is<Split>(operation)) {
        if (split(frame.plan.shapes, rows, operation, routine)) return null;
        return unsupported("CSHARP", "slice split", siteOf(program, row.origin));
    }
    if (is<Bound>(operation) && !operation.check(frame.plan.test)) return null;
    if (is<UnpackList>(operation)) {
        if (unpackList(frame.plan.shapes, rows, operation, routine)) return null;
        return unsupported("CSHARP", "list pattern", siteOf(program, row.origin));
    }
    if (is<Unpack>(operation)) {
        unpack(program, rows, operation, routine);
        return null;
    }
    let result = is<Bound>(operation) ? bound(frame.plan.shapes, rows, operation) : is<Call>(operation) ? call(frame.plan.shapes, rows, operation, routine, frame.plan.choices) : transfer(frame.plan.shapes, rows, operation);
    if (result === null) return unsupported("CSHARP", is<Call>(operation) ? "call target or arguments" : "operation or place representation", siteOf(program, row.origin));
    bindRead(result, routine);
    append(frame.plan.nesting, routine, move(result));
    return null;
}

export function scope(frame: mut<Frame>, mark: ScopeId, block: Block, routine: mut<Routine>): Refusal | null {
    declare(frame.plan, mark, routine);
    const storage = openStorage(routine, mark.position);
    const region = frame.plan.regions.at(mark);
    if (region === null) {
        const refused = blockPart(frame, block, 0, block.count, routine);
        if (refused !== null) return refused;
    } else {
        const cases = frame.numbers.cases(frame.plan.releases, mark, region);
        routine.selectors.add(mark.position);
        const before = blockPart(frame, block, 0, region.first, routine);
        if (before !== null) return before;
        if (cases.count() > 1) frame.open.add(mark);
        let start = new Try(null);
        if (region.form.same(catchForm)) start.reset = mark.position;
        routine.statements.add(start);
        const inside = blockPart(frame, block, region.first, region.last + 1, routine);
        if (inside !== null) return inside;
        if (cases.count() > 1) frame.open.pop();
        handler(frame, mark, region, cases, routine);
        const after = blockPart(frame, block, region.last + 1, block.count, routine);
        if (after !== null) return after;
    }
    if (mark.same(rootScope()) && routine.returns.count !== 0) {
        routine.statements.add(new Unreachable());
        for (const slot of routine.returns) {
            routine.statements.add(new Label(slot, giveResult));
            routine.statements.add(new Return(slot));
        }
    }
    if (storage) closeStorage(routine, mark.position);
    return null;
}

function blockPart(frame: mut<Frame>, block: Block, first: uint32, end: uint32, routine: mut<Routine>): Refusal | null {
    for (let i = first; i < end; i += 1) {
        const id = frame.plan.code.body.rows.operation(block, i);
        if (!frame.plan.code.reached(id)) continue;
        const facts = frame.plan.code.facts.operations.at(id);
        const leaves = is<Leave>(frame.plan.code.body.rows.operations.at(id).operation);
        const catches = facts.fails && needsHandler(frame, id);
        if (catches) {
            let start = new Try(null);
            start.operation = id.position;
            routine.statements.add(start);
        }
        const replaced = previous(frame, id, routine);
        const completes = facts.completes;
        const invalid = write(id, routine, frame, catches);
        if (invalid !== null) return invalid;
        if (catches) {
            routine.statements.add(new Cleanup(id.position));
            edge(frame, id, wayFailed, routine);
            routine.statements.add(new EndCondition(false));
            routine.statements.add(new End());
        }
        if (replaced) propagate(routine);
        if (!completes) {
            if (!leaves) routine.statements.add(new Unreachable());
            break;
        }
        edge(frame, id, wayCompleted, routine);
    }
    return null;
}

function writeStatements(frame: mut<Frame>, block: Block, routine: mut<Routine>): Refusal | null {
    return blockPart(frame, block, 0, block.count, routine);
}

function protect(id: OperationId, routine: mut<Routine>, frame: mut<Frame>): Refusal | null {
    const row: borrow<Operation> = frame.plan.code.body.rows.operations.at(id).operation;
    if (!is<Protect>(row)) throw new Error("Expected Protect");
    const handler = row.handler;
    const finalizer = row.finalizer;
    if (finalizer !== null) {
        routine.statements.add(new Guard(id.position));
        frame.guards.open(id);
    }
    if (handler !== null) routine.statements.add(new Try(handler.error.position));
    const body = writeStatements(frame, row.body, routine);
    if (body !== null) return body;
    if (handler !== null) {
        routine.statements.add(new Catch(handler.error.position));
        const invalid = writeStatements(frame, handler.body, routine);
        if (invalid !== null) return invalid;
        let done = new End();
        done.handler = true;
        routine.statements.add(done);
    }
    if (finalizer !== null) {
        frame.guards.close();
        routine.statements.add(new Finalize(id.position));
        restoreCases(frame, id, handler !== null, true, routine);
        const invalid = writeStatements(frame, finalizer.body, routine);
        if (invalid !== null) return invalid;
        // A replaced return can have a different type from the body's
        // result. Never emit a CLR return for a continuation that cannot resume.
        for (let i: uint32 = 0; i < finalizer.body.count; i += 1) {
            const step = frame.plan.code.body.rows.operation(finalizer.body, i);
            if (frame.plan.code.reached(step) && !frame.plan.code.facts.operations.at(step).completes) return null;
        }
        restoreCases(frame, id, handler !== null, false, routine);
        frame.guards.resume(frame.plan.code, id, routine);
    }
    return null;
}
