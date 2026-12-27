import { internal } from "../selection/diagnostic.js";
import { bindRead } from "./slots/lending.js";
import { Produce } from "@core/operations/control";
import { Start, Yield, Advance, Await, Background } from "@core/operations/control";
import { begin, scan } from "./control/iteration.js";
import { suspend, request } from "./control/suspend.js";
import type { Body } from "@core/bodies/body";
import type { Verified } from "@core/bodies/verified";
import { DefaultValue } from "../tree/expression.js";
import { joinText } from "./values/text.js";
import { Copy, Pin, Unpin } from "@core/operations/transfer";
import { openStorage, closeStorage } from "./releases/ending.js";
import { array } from "./values/array.js";
import { bound, split } from "./operations/list.js";
import { Split } from "@core/operations/split";
import { Bound } from "@core/operations/compute";
import { environment } from "./types/environment.js";
import { view } from "./values/view.js";
import { Join, InterfaceBuild, ClosureBuild, ArrayBuild, ArrayFill, Complete } from "@core/operations/build";
import { Call, SlotTarget } from "@core/operations/call";
import { Choose, Leave, Loop, Protect, Scope, ThrowExit } from "@core/operations/control";
import type { OperationId, Operation, OperationRow } from "@core/operations/operation";
import type { Block } from "@core/storage/block";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import type { Routine } from "../tree/routine.js";
import { Return, Try, Catch, Guard, Finalize, Raise, Unreachable, Else, End, If, Goto, Label, loopTest, loopStep, loopDone, giveResult, Line } from "../tree/statement.js";
import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { UnpackList, Unpack } from "@core/operations/parts";
import { unpackList, unpack } from "./operations/parts.js";
import { rootScope, type ScopeId } from "@core/storage/marks";
import { wayEnded, wayCompleted, wayLeft, wayYes, wayNo } from "@core/bodies/edge";
import type { Plan } from "./slots/plan.js";
import { Frame } from "./frame/frame.js";
import { resume } from "./control/finalizer.js";
import { append } from "./slots/append.js";
import { declare } from "./releases/flags.js";
import { before, edge, handler, enter, failed } from "./releases/handler.js";
import { Assign, Cleanup, ReceiveItem, EndCondition } from "../tree/statement.js";
import { call } from "./operations/call.js";
import { transfer } from "./operations/transfer.js";
import { operand } from "./slots/operand.js";

function write(id: OperationId, routine: mut<Routine>, frame: Frame, guarded: boolean): Refusal | null {
    const program: borrow<Program> = frame.plan.program;
    const code: borrow<Verified> = frame.plan.code;
    const row: OperationRow = code.body.row(id);
    const operation: borrow<Operation> = row.operation;
    if (is<Complete>(operation) || is<Pin>(operation) || is<Unpin>(operation)) return null;
    const rows: borrow<Body> = code.body;
    const site = program.site(row.origin);
    const module = program.module(site.module);
    const root = frame.plan.sourceRoot;
    const path = module.language() || root.isEmpty ? "" : module.path.startsWith("/") ? module.path : root + module.path;
    const line: uint32 = module.language() ? 0 : program.position(site.module, site.start).line;
    routine.statements.add(new Line(path, line + 1));
    if (is<Scope>(operation)) return scope(frame.plan, operation.mark, operation.body, routine);
    if (is<Choose>(operation)) {
        const other = operation.no;
        const test = operand(frame.plan.shapes, rows, operation.test);
        if (test === null) return internal("branch operand", siteOf(program, row.origin));
        append(frame.plan, id, routine, new If(move(test)));
        edge(frame, id, wayYes, routine);
        const yes = writeStatements(frame, operation.yes, frame.plan.outline.inside(id), routine);
        if (yes !== null) return yes;
        routine.statements.add(new Else());
        edge(frame, id, wayNo, routine);
        const no = writeStatements(frame, other, frame.plan.outline.inside(id) + (1), routine);
        routine.statements.add(new End());
        return no;
    }
    if (is<Advance>(operation)) return advance(frame, id, operation, routine, guarded);
    if (is<Loop>(operation)) {
        begin(frame.plan.code, id, routine);
        const next = operation.step;
        const loop = operation.mark.position;
        routine.statements.add(new Label(loop, loopTest));
        const body = writeStatements(frame, operation.body, frame.plan.outline.inside(id), routine);
        if (body !== null) return body;
        routine.statements.add(new Label(loop, loopStep));
        const step = writeStatements(frame, next, frame.plan.outline.inside(id) + (1), routine);
        routine.statements.add(new Goto(new Label(loop, loopTest)));
        routine.statements.add(new Label(loop, loopDone));
        return step;
    }
    if (is<Leave>(operation)) {
        edge(frame, id, wayLeft, routine);
        const exit = operation.exit;
        if (is<ThrowExit>(exit)) {
            const error = exit.error;
            if (!is<Id<Slot>>(error)) return internal("constant error", siteOf(program, row.origin));
            routine.statements.add(new Raise(error.position));
        }
        return null;
    }
    if (is<Protect>(operation)) return protect(id, routine, frame);
    return data(id, routine, frame);
}

function advance(frame: Frame, id: OperationId, operation: Advance, routine: mut<Routine>, guarded: boolean): Refusal | null {
    const item = operation.item;
    if (is<Produce>(item)) request(frame, id, operation, routine, guarded);
    else scan(operation.source.position, item, routine);
    edge(frame, id, wayEnded, routine);
    const refused = writeStatements(frame, operation.end, frame.plan.outline.inside(id), routine);
    if (refused !== null) return refused;
    routine.statements.add(new End());
    if (!is<Produce>(item)) return null;
    const result = item.value.position;
    routine.statements.add(new ReceiveItem(operation.source.position, result, routine.slots[result].type.storage(), item.waits));
    return null;
}

function data(id: OperationId, routine: mut<Routine>, frame: Frame): Refusal | null {
    const program: borrow<Program> = frame.plan.program;
    const rows: borrow<Body> = frame.plan.code.body;
    const row: OperationRow = rows.row(id);
    const operation: borrow<Operation> = row.operation;
    if (is<Call>(operation) && is<SlotTarget>(operation.target)) {
        const receiver = rows.taken(rows.at(operation.inputs, 0));
        // All inputs have already been evaluated. The closed program has
        // no possible receiver and thus no callable signature to invent.
        if (is<Id<Slot>>(receiver) && !frame.plan.choices.deliveries.has(rows.slot(receiver).type.position)) {
            routine.statements.add(new Unreachable());
            return null;
        }
    }
    if (is<Await | Background | Start | Yield>(operation)) {
        if (suspend(frame, id, operation, routine)) return null;
        return internal("suspension operand", siteOf(program, row.origin));
    }
    if (is<InterfaceBuild>(operation)) {
        if (view(frame.plan, operation, routine)) return null;
        return internal("interface ownership or receiver storage", siteOf(program, row.origin));
    }
    if (is<ClosureBuild>(operation)) {
        environment(frame.plan, id, operation, routine);
        return null;
    }
    if (is<ArrayBuild>(operation) || is<ArrayFill>(operation)) {
        if (array(frame.plan.shapes, rows, operation, routine)) return null;
        return internal("array construction", siteOf(program, row.origin));
    }
    if (is<Split>(operation)) {
        if (split(frame.plan.shapes, rows, operation, routine)) return null;
        return internal("slice split", siteOf(program, row.origin));
    }
    if (is<Bound>(operation) && !operation.check(frame.plan.test)) return null;
    if (is<UnpackList>(operation)) {
        if (unpackList(frame.plan.shapes, rows, operation, frame.plan.deferredUnpacks.has(id.position), routine)) return null;
        return internal("list pattern", siteOf(program, row.origin));
    }
    if (is<Unpack>(operation)) {
        unpack(program, rows, operation, routine);
        return null;
    }
    if (frame.plan.prefixes.empty.has(id.position)) {
        if (is<Copy>(operation)) {
            let empty = new Assign(operation.result.position, new DefaultValue());
            empty.install = true;
            routine.statements.add(move(empty));
        }
        return null;
    }
    let result = is<Bound>(operation) ? bound(frame.plan.shapes, rows, operation)
        : is<Call>(operation) ? call(frame.plan.shapes, rows, operation, routine, frame.plan.choices)
        : is<Join>(operation) ? joinText(frame.plan.shapes, rows, operation, frame.plan.prefixes.skipFirst.has(id.position))
        : transfer(frame.plan.shapes, rows, operation);
    if (result === null) return internal(is<Call>(operation) ? "call target or arguments" : "operation or place representation", siteOf(program, row.origin));
    bindRead(result, routine);
    append(frame.plan, id, routine, move(result));
    return null;
}

export function scope(plan: Plan, mark: ScopeId, block: Block, routine: mut<Routine>): Refusal | null {
    const frame = new Frame(plan, mark);
    declare(frame.plan, mark, routine);
    const storage = openStorage(routine, mark.position);
    if (mark.same(rootScope())) enter(frame, null, routine);
    const region = frame.plan.projection.region(mark);
    if (region === null) {
        const refused = writeStatements(frame, block, frame.plan.outline.scope(mark), routine);
        if (refused !== null) return refused;
    } else {
        routine.selectors.add(mark.position);
        const prior = blockPart(frame, block, 0, region.first, routine);
        if (prior !== null) return prior;
        let start = new Try(null);
        start.reset = mark.position;
        routine.statements.add(start);
        if (block.count === 0) enter(frame, region.block.position, routine);
        const inside = blockPart(frame, block, region.first, region.after, routine);
        if (inside !== null) return inside;
        handler(frame, mark, region, routine);
        const after = blockPart(frame, block, region.after, block.count, routine);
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

function blockPart(frame: Frame, block: Block, first: uint32, end: uint32, routine: mut<Routine>): Refusal | null {
    for (let i = first; i < end; i += 1) {
        const id = frame.plan.code.body.operation(block, i);
        if (!frame.plan.code.reached(id)) continue;
        const completes = frame.plan.code.completes(id);
        const leaves = is<Leave>(frame.plan.code.body.row(id).operation);
        const catches = frame.plan.code.fails(id);
        if (catches) {
            let start = new Try(null);
            start.operation = id.position;
            routine.statements.add(start);
        }
        frame.plan.prefixes.prepare(frame.plan.shapes, frame.plan.code, id, routine);
        const installed = before(frame, id, routine);
        if (!installed && !frame.plan.nesting.spares(id)) {
            const invalid = write(id, routine, frame, catches);
            if (invalid !== null) return invalid;
        }
        if (catches) {
            routine.statements.add(new Cleanup(id.position));
            failed(frame, id, routine);
            routine.statements.add(new EndCondition(false));
            routine.statements.add(new End());
        }
        if (!completes) {
            if (!leaves) routine.statements.add(new Unreachable());
            break;
        }
        edge(frame, id, wayCompleted, routine);
    }
    return null;
}

function writeStatements(frame: Frame, block: Block, number: uint32, routine: mut<Routine>): Refusal | null {
    if (block.count === 0) enter(frame, number, routine);
    return blockPart(frame, block, 0, block.count, routine);
}

function protect(id: OperationId, routine: mut<Routine>, frame: Frame): Refusal | null {
    const row: Operation = frame.plan.code.body.row(id).operation;
    if (!is<Protect>(row)) throw new Error("Expected Protect");
    const handler = row.handler;
    const finalizer = row.finalizer;
    if (finalizer !== null) {
        routine.statements.add(new Guard(id.position));
    }
    if (handler !== null) routine.statements.add(new Try(handler.error.position));
    const body = writeStatements(frame, row.body, frame.plan.outline.inside(id), routine);
    if (body !== null) return body;
    if (handler !== null) {
        routine.statements.add(new Catch(handler.error.position));
        const invalid = writeStatements(frame, handler.body, frame.plan.outline.inside(id) + (1), routine);
        if (invalid !== null) return invalid;
        let done = new End();
        done.handler = true;
        routine.statements.add(done);
    }
    if (finalizer !== null) {
        routine.statements.add(new Finalize(id.position));
        const offset: uint32 = handler === null ? 1 : 2;
        const invalid = writeStatements(frame, finalizer.body, frame.plan.outline.inside(id) + offset, routine);
        if (invalid !== null) return invalid;
        // A replaced return can have a different type from the body's
        // result. Never emit a CLR return for a continuation that cannot resume.
        for (let i: uint32 = 0; i < finalizer.body.count; i += 1) {
            const step = frame.plan.code.body.operation(finalizer.body, i);
            if (frame.plan.code.reached(step) && !frame.plan.code.completes(step)) return null;
        }
        resume(frame.plan.code, id, routine);
    }
    return null;
}
