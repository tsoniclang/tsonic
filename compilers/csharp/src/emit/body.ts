import { scalarExit, finishArm, type ScalarExit } from "./control/result.js";
import type { Chain } from "@program/reads/chain";
import type { TypeRow } from "@types/rows/type-rows";
import { operand } from "./slots/operand.js";
import { internal } from "../selection/diagnostic.js";
import { bindRead } from "./slots/lending.js";
import { Produce } from "@core/operations/control";
import { Start, Yield, Advance, Await, Background } from "@core/operations/control";
import { begin, maker, round, scan } from "./control/iteration.js";
import { suspend, request } from "./control/suspend.js";
import type { Body } from "@core/bodies/body";
import type { Verified } from "@core/bodies/verified";
import { joinText } from "./values/text.js";
import { Pin, Unpin } from "@core/operations/transfer";
import { openStorage } from "./releases/ending.js";
import { array } from "./values/array.js";
import { bound, split } from "./operations/list.js";
import { Split } from "@core/operations/split";
import { Bound } from "@core/operations/compute";
import { environment } from "./types/environment.js";
import { view } from "./values/view.js";
import { initialize } from "./operations/build.js";
import { Begin, Join, InterfaceBuild, ClosureBuild, ArrayBuild, ArrayFill, Complete } from "@core/operations/build";
import { Call, SlotTarget } from "@core/operations/call";
import { Choose, Leave, Loop, Protect, Scope, ThrowExit } from "@core/operations/control";
import type { OperationId, Operation, OperationRow } from "@core/operations/operation";
import type { Block } from "@core/storage/block";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { LoopScope, type Routine } from "../tree/routine.js";
import {
    Case,
    Switch,
    Return,
    Try,
    Guard,
    Raise,
    Unreachable,
    Label,
    Loop as While,
    giveResult,
} from "../tree/statement.js";
import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import { UnpackList, Unpack } from "@core/operations/parts";
import { unpackList, unpack } from "./operations/parts.js";
import { rootScope, type ScopeId } from "@core/storage/marks";
import { wayEnded, wayCompleted, wayLeft, wayYes, wayNo } from "@core/bodies/edge";
import type { Plan } from "./slots/plan.js";
import { Frame } from "./frame/frame.js";
import { emitValue, location, predicate } from "./slots/placement.js";
import { known, condition, cases, caseValue } from "./control/control.js";
import { declare } from "./releases/flags.js";
import { before, edge, handler, enter, openFailure, protects } from "./releases/handler.js";
import { ReceiveItem } from "../tree/statement.js";
import { call } from "./operations/call.js";
import { transfer } from "./operations/transfer.js";

function write(
    id: OperationId,
    routine: mut<Routine>,
    frame: Frame,
    guarded: boolean,
    exit: ScalarExit | null,
): Refusal | null {
    const program: borrow<Program> = frame.plan.program;
    const code: borrow<Verified> = frame.plan.code;
    const row: OperationRow = code.body.row(id);
    const operation: borrow<Operation> = row.operation;
    if (is<Complete>(operation) || is<Pin>(operation) || is<Unpin>(operation)) {
        return null;
    }
    routine.add(location(frame.plan, id));
    if (is<Scope>(operation)) {
        return scope(frame.plan, operation.mark, operation.body, routine);
    }
    if (is<Choose>(operation)) {
        return choose(frame, id, operation, routine, exit);
    }
    if (is<Advance>(operation)) {
        return advance(frame, id, operation, routine, guarded);
    }
    if (is<Loop>(operation)) {
        return repeat(frame, id, operation, routine);
    }
    if (is<Leave>(operation)) {
        edge(frame, id, wayLeft, routine);
        const exit = operation.exit;
        if (is<ThrowExit>(exit)) {
            const error = exit.error;
            if (!is<Id<Slot>>(error)) {
                return internal("constant error", siteOf(program, row.origin));
            }
            routine.add(new Raise(error.position));
        }
        return null;
    }
    if (is<Protect>(operation)) {
        return protect(id, routine, frame);
    }
    return data(id, routine, frame);
}

function choose(
    frame: Frame,
    id: OperationId,
    operation: Choose,
    routine: mut<Routine>,
    exit: ScalarExit | null,
): Refusal | null {
    const choices = exit === null ? cases(frame.plan, id) : null;
    if (choices !== null) {
        return dispatch(frame, choices, routine);
    }
    const test = predicate(frame.plan, id, operation);
    if (test === null) {
        return internal("branch operand", siteOf(frame.plan.program, frame.plan.code.body.row(id).origin));
    }
    const selected = known(test);
    const first = frame.plan.outline.inside(id);
    if (selected !== null) {
        edge(frame, id, selected ? wayYes : wayNo, routine);
        const issue = selected
            ? writeStatements(frame, operation.yes, first, routine)
            : writeStatements(frame, operation.no, first + 1, routine);
        finishArm(frame.plan, exit, routine);
        return issue;
    }
    const yes = routine.child();
    const no = routine.child();
    routine.enter(yes);
    edge(frame, id, wayYes, routine);
    const positive = writeStatements(frame, operation.yes, first, routine);
    if (positive !== null) {
        return positive;
    }
    finishArm(frame.plan, exit, routine);
    routine.leave();
    routine.enter(no);
    edge(frame, id, wayNo, routine);
    const negative = writeStatements(frame, operation.no, first + 1, routine);
    if (negative !== null) {
        return negative;
    }
    finishArm(frame.plan, exit, routine);
    routine.leave();
    routine.branch(move(test), yes, no);
    return null;
}

function dispatch(frame: Frame, choices: Chain, routine: mut<Routine>): Refusal | null {
    const first = choices.at(0);
    const subject = operand(frame.plan.shapes, frame.plan.code.body, first.value);
    if (subject === null) {
        return internal("switch operand", siteOf(frame.plan.program, frame.plan.code.body.row(first.test).origin));
    }
    const otherwise = routine.child();
    let result = new Switch(move(subject), is<Id<TypeRow>>(first.key), otherwise);
    routine.switches += 1;
    for (let i: uint32 = 0; i < choices.count(); i += 1) {
        const arm = choices.at(i);
        const body = routine.child();
        result.arms.push(new Case(caseValue(frame.plan, arm), body));
        routine.enter(body);
        edge(frame, arm.choice, wayYes, routine);
        const invalid = writeStatements(frame, arm.body, frame.plan.outline.inside(arm.choice), routine);
        if (invalid !== null) {
            return invalid;
        }
        routine.leave();
    }
    const last = choices.at(choices.count() - 1).choice;
    routine.enter(otherwise);
    edge(frame, last, wayNo, routine);
    const bad = writeStatements(frame, choices.otherwise, frame.plan.outline.inside(last) + 1, routine);
    if (bad !== null) {
        return bad;
    }
    routine.leave();
    routine.switches -= 1;
    routine.add(move(result));
    return null;
}

function repeat(frame: Frame, id: OperationId, operation: Loop, routine: mut<Routine>): Refusal | null {
    begin(frame.plan, id, routine);
    const mark = operation.mark.position;
    const first = frame.plan.outline.inside(id);
    const header = condition(frame.plan, id);
    const after = header !== null && header.after;
    const body = routine.child();
    const step = routine.child();
    const start: uint32 = header !== null && !after ? 1 : 0;
    const end = after ? operation.step.count - 1 : operation.step.count;
    const index = routine.loops.len();
    routine.loops.push(new LoopScope(mark, end !== 0, routine.switches));
    routine.enter(body);
    const refused =
        start === 0
            ? writeStatements(frame, operation.body, first, routine)
            : blockPart(frame, operation.body, start, operation.body.count, routine);
    if (refused !== null) {
        return refused;
    }
    routine.leave();
    routine.loops[index].stepping = true;
    routine.enter(step);
    const bad = after
        ? blockPart(frame, operation.step, 0, end, routine)
        : writeStatements(frame, operation.step, first + 1, routine);
    if (bad !== null) {
        return bad;
    }
    routine.leave();
    routine.loops.pop();
    if (header === null) {
        routine.add(new While(mark, body, step, false, null));
    } else {
        const { test } = move(header);
        routine.add(new While(mark, body, step, after, move(test)));
    }
    return null;
}

function advance(
    frame: Frame,
    id: OperationId,
    operation: Advance,
    routine: mut<Routine>,
    guarded: boolean,
): Refusal | null {
    const item = operation.item;
    if (is<Produce>(item)) {
        request(frame, id, operation, routine, guarded);
    } else {
        scan(operation.source.position, item, routine);
    }
    edge(frame, id, wayEnded, routine);
    const refused = writeStatements(frame, operation.end, frame.plan.outline.inside(id), routine);
    if (refused !== null) {
        return refused;
    }
    routine.leave();
    if (!is<Produce>(item)) {
        return null;
    }
    const result = item.value.position;
    if (routine.makers.containsKey(id.position)) {
        routine.makers[id.position].delivery = routine.nodes.len();
    }
    routine.add(
        new ReceiveItem(
            operation.source.position,
            result,
            routine.slots[result].type.storage(),
            item.waits,
            routine.relays.contains(id.position),
        ),
    );
    return null;
}

function data(id: OperationId, routine: mut<Routine>, frame: Frame): Refusal | null {
    const program: borrow<Program> = frame.plan.program;
    const rows: borrow<Body> = frame.plan.code.body;
    const row: OperationRow = rows.row(id);
    const operation: borrow<Operation> = row.operation;
    const target = is<Call>(operation) ? frame.plan.shapes.selected.index.target(routine.method, id, operation) : null;
    if (target !== null && routine.outcome === null) {
        maker(frame.plan, id, target, routine);
    }
    if (is<Call>(operation) && is<SlotTarget>(target)) {
        const receiver = rows.taken(rows.at(operation.inputs, 0));
        // All inputs have already been evaluated. The closed program has
        // no possible receiver and thus no callable signature to invent.
        if (is<Id<Slot>>(receiver) && !frame.plan.choices.available(rows.slot(receiver).type.position)) {
            routine.add(new Unreachable());
            return null;
        }
    }
    if (is<Await | Background | Start | Yield>(operation)) {
        if (suspend(frame, id, operation, routine)) {
            return null;
        }
        return internal("suspension operand", siteOf(program, row.origin));
    }
    if (is<InterfaceBuild>(operation)) {
        if (view(frame.plan, id, operation, routine)) {
            return null;
        }
        return internal("interface ownership or receiver storage", siteOf(program, row.origin));
    }
    if (is<ClosureBuild>(operation)) {
        environment(frame.plan, id, operation, routine);
        return null;
    }
    if (is<ArrayBuild>(operation) || is<ArrayFill>(operation)) {
        if (array(frame.plan.shapes, rows, operation, routine)) {
            return null;
        }
        return internal("array construction", siteOf(program, row.origin));
    }
    if (is<Split>(operation)) {
        if (split(frame.plan, id, operation, routine)) {
            return null;
        }
        return internal("slice split", siteOf(program, row.origin));
    }
    if (is<Bound>(operation) && !operation.check(frame.plan.test)) {
        return null;
    }
    if (is<UnpackList>(operation)) {
        if (unpackList(frame.plan.shapes, rows, operation, id, routine)) {
            return null;
        }
        return internal("list pattern", siteOf(program, row.origin));
    }
    if (is<Unpack>(operation)) {
        unpack(program, rows, operation, routine);
        return null;
    }
    if (frame.plan.prefixes.supplyEmpty(id, operation, routine)) {
        return null;
    }
    let result = is<Bound>(operation)
        ? bound(frame.plan.shapes, rows, operation)
        : is<Call>(operation) && target !== null
          ? call(frame.plan.shapes, rows, operation, target, routine, frame.plan.choices, frame.plan.test)
          : is<Join>(operation)
            ? joinText(frame.plan.shapes, rows, operation, frame.plan.prefixes.skipFirst.contains(id.position))
            : transfer(frame.plan.shapes, frame.plan.code, id, operation, frame.plan.placement.copies);
    if (result === null) {
        return internal(
            is<Call>(operation) ? "call target or arguments" : "operation or place representation",
            siteOf(program, row.origin),
        );
    }
    if (is<Call>(operation)) {
        frame.plan.placement.supply(result);
    }
    bindRead(result, routine);
    emitValue(frame.plan, id, routine, move(result));
    return null;
}

export function scope(plan: Plan, mark: ScopeId, block: Block, routine: mut<Routine>): Refusal | null {
    const frame = new Frame(plan, mark);
    declare(frame.plan, mark, routine);
    const storage = openStorage(routine, mark.position);
    const region = frame.plan.projection.region(mark);
    if (region !== null && protects(plan, mark, region, routine)) {
        routine.selectors.insert(mark.position);
    }
    if (mark.same(rootScope())) {
        enter(frame, null, routine);
    }
    if (region === null || !routine.selectors.contains(mark.position)) {
        const refused = writeStatements(frame, block, frame.plan.outline.scope(mark), routine);
        if (refused !== null) {
            return refused;
        }
    } else {
        const prior = blockPart(frame, block, 0, region.first, routine);
        if (prior !== null) {
            return prior;
        }
        const body = routine.child();
        const cleanup = routine.child();
        let start = new Try(body, cleanup, null);
        start.reset = mark.position;
        routine.add(start);
        routine.enter(body);
        if (block.count === 0) {
            enter(frame, region.block.position, routine);
        }
        const inside = blockPart(frame, block, region.first, region.after, routine);
        if (inside !== null) {
            return inside;
        }
        routine.leave();
        routine.enter(cleanup);
        handler(frame, mark, region, routine);
        routine.leave();
        const after = blockPart(frame, block, region.after, block.count, routine);
        if (after !== null) {
            return after;
        }
    }
    if (mark.same(rootScope()) && routine.returns.len() !== 0) {
        routine.requireExit();
        for (let slot: uint32 = 0; slot < routine.slots.len(); slot += 1) {
            if (!routine.returns.contains(slot)) {
                continue;
            }
            routine.add(new Label(slot, giveResult));
            routine.add(new Return(slot));
        }
    }
    if (storage) {
        routine.leave();
    }
    return null;
}

function blockPart(frame: Frame, block: Block, first: uint32, end: uint32, routine: mut<Routine>): Refusal | null {
    const parent = routine.current;
    for (let i = first; i < end; i += 1) {
        const id = frame.plan.code.body.operation(block, i);
        if (!frame.plan.code.reached(id)) {
            continue;
        }
        if (is<Begin>(frame.plan.code.body.row(id).operation)) {
            const stores = initialize(frame.plan, id, end - i, routine);
            if (stores !== 0) {
                i += stores;
                continue;
            }
        }
        const completes = frame.plan.code.completes(id);
        const leaves = is<Leave>(frame.plan.code.body.row(id).operation);
        const failure = openFailure(frame, id, routine);
        frame.plan.prefixes.prepare(frame.plan.shapes, frame.plan.code, id, routine);
        const installed = before(frame, id, routine);
        if (!installed && !frame.plan.nesting.spares(id) && !frame.plan.placement.inside.contains(id.position)) {
            const tail = failure ? null : scalarExit(frame.plan, block, i, end, routine);
            const invalid = write(id, routine, frame, failure, tail);
            if (invalid !== null) {
                return invalid;
            }
            if (tail !== null) {
                break;
            }
        }
        if (failure) {
            routine.leave();
        }
        if (routine.makers.len() !== 0) {
            round(routine, id);
        }
        if (!completes) {
            if (!leaves) {
                routine.requireExit();
            }
            break;
        }
        edge(frame, id, wayCompleted, routine);
    }
    if (routine.current !== parent) {
        routine.leave();
    }
    return null;
}

function writeStatements(frame: Frame, block: Block, number: uint32, routine: mut<Routine>): Refusal | null {
    if (block.count === 0) {
        enter(frame, number, routine);
    }
    return blockPart(frame, block, 0, block.count, routine);
}

function protect(id: OperationId, routine: mut<Routine>, frame: Frame): Refusal | null {
    const row: Operation = frame.plan.code.body.row(id).operation;
    if (!is<Protect>(row)) {
        throw new Error("Expected Protect");
    }
    const handler = row.handler;
    const finalizer = row.finalizer;
    const first = frame.plan.outline.inside(id);
    const exit = finalizer === null ? null : routine.child();
    if (exit !== null) {
        const region = routine.child();
        routine.add(new Guard(id.position, region, exit));
        routine.enter(region);
        routine.catches += 1;
    }
    const caught = handler === null ? null : routine.child();
    if (caught !== null && handler !== null) {
        const region = routine.child();
        routine.add(new Try(region, caught, handler.error.position));
        routine.enter(region);
        routine.catches += 1;
    }
    const body = writeStatements(frame, row.body, first, routine);
    if (body !== null) {
        return body;
    }
    if (caught !== null && handler !== null) {
        routine.leave();
        routine.enter(caught);
        const invalid = writeStatements(frame, handler.body, first + 1, routine);
        if (invalid !== null) {
            return invalid;
        }
        routine.leave();
        routine.catches -= 1;
    }
    if (exit !== null && finalizer !== null) {
        routine.leave();
        routine.catches -= 1;
        routine.enter(exit);
        const offset: uint32 = handler === null ? 1 : 2;
        const invalid = writeStatements(frame, finalizer.body, first + offset, routine);
        if (invalid !== null) {
            return invalid;
        }
        routine.leave();
    }
    return null;
}
