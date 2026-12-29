import type { Selection } from "@program/targets/selection/selection";
import { bodyExecutor, callerArgument, externalExecutor, valueExecutor } from "../../machine/driver.js";
import { MachineTarget, SliceAction } from "@core/operations/machine";
import { machineCall, machineValue } from "../../machine/call.js";
import { viewPath } from "../../layout/view.js";
import { roleAcknowledged } from "@core/storage/origin";

import { callableType, plainTable } from "../../layout/deliveries.js";
import type { Instance } from "@core/bodies/function";
import type { Taken } from "@core/storage/place";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import type { OperationId } from "@core/operations/operation";
import { concat } from "../../platform/format.js";
import { callerLoan, pointer } from "../../layout/loan.js";
import { argument, jobAt, Position, returnsInput } from "./argument.js";
import type { Slot } from "@core/storage/slot";

import { sliceBase } from "./list.js";

import { SlotTarget, ValueTarget, Call } from "@core/operations/call";
import type { ExternalKey, InstanceKey } from "@core/storage/key";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { arrowPath, externalName, externalWalk } from "../../selection/names.js";

import { ArrowForm } from "../../tree/type.js";
import { Dispatch, Indirect, Address, Builtin, type Expression, Invoke } from "../../tree/expression.js";
import { Assign, directSequence, Evaluate, runningIndependent, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Ending } from "../releases/ending.js";

import { taken } from "../slots/operand.js";

// Use the established physical representation before registering any
// reads. The start of a byte walk has no operand in the generated code.
export function call(
    tree: mut<Tree>,
    ending: Ending,
    program: Program,
    code: Verified,
    id: OperationId,
): Statement | null {
    const frame = ending.frame;
    const operation = code.body.row(id);
    const original = operation.operation;
    if (!is<Call>(original)) {
        return null;
    }
    const row = frame.layout.selection.index.call(frame.uses.body, id, original);
    const target = row.target;
    let args = argumentsOf(tree, ending, program, code, id);
    if (args === null) {
        return null;
    }
    if (is<MachineTarget>(target)) {
        return machineCall(tree, ending, program, id, args);
    }
    const fails = plainTable(program, frame.layout, code, row)
        ? null
        : frame.layout.selection.failures.operation(program, frame.uses.body, id);
    if (is<SlotTarget>(target)) {
        if (row.inputs.count === 0) {
            return null;
        }
        const run = tree.expressions.run(args);
        const receiver = code.body.taken(code.body.at(row.inputs, 0));
        const type = is<Id<Slot>>(receiver) ? code.body.slot(receiver).type : null;
        const view = type !== null && frame.layout.sliced(type);
        const owner = type !== null && !view && frame.layout.environments.inherited(type) ? viewPath(type) : null;
        const dispatch = new Dispatch(target.position, run, fails, owner);
        const result = view ? tree.verified(dispatch) : tree.expressions.add(dispatch);
        const slot = row.result;
        return slot === null ? new Evaluate(result) : new Assign(frame.name(slot), result);
    }
    if (is<ValueTarget>(target)) {
        const fn = callable(tree, ending, program, code, target.callee);
        if (fn === null) {
            return null;
        }
        const run = tree.expressions.run(args);
        const type = callableType(program, code, target.callee);
        if (type === null) {
            return null;
        }
        const callee = target.callee;
        const job = is<Id<Slot>>(callee) && frame.layout.environments.job(frame.uses.body, callee.position);
        let indirect = new Indirect(fn, run, job ? (fails ?? false) : fails);
        indirect.form = job ? new ArrowForm(false, "job", false, false, false) : frame.layout.arrow(program, type);
        if (!job) {
            tree.usage.invoke(arrowPath(type));
        }
        const result = tree.expressions.add(indirect);
        const slot = row.result;
        return slot === null ? new Evaluate(result) : new Assign(frame.name(slot), result);
    }
    if (
        is<Id<ExternalKey>>(target) &&
        program.external(target).rules.unsafe &&
        !operation.origin.role.same(roleAcknowledged)
    ) {
        return null;
    }
    return direct(tree, ending, program, row, args);
}

function direct(
    tree: mut<Tree>,
    ending: Ending,
    program: Program,
    row: Call,
    args: IdList<Expression>,
): Statement | null {
    const frame = ending.frame;
    const target = row.target;
    if (is<Id<ExternalKey>>(target)) {
        const slot = row.result;
        const mode: uint32 = slot === null ? 0 : frame.uses.localFrame(slot.position);
        const path = concat("crate::", mode === directSequence ? externalWalk(target) : externalName(target));
        const values = tree.expressions.run(args);
        const fails = program.external(target).rules.effects.mayFail;
        let call = new Builtin(path, values, fails);
        if (mode === runningIndependent) {
            call.runningPath = concat("crate::", externalWalk(target));
        }
        const native = tree.expressions.add(call);
        if (slot === null) {
            return new Evaluate(native);
        }
        return new Assign(frame.name(slot), native);
    }
    if (!is<Id<InstanceKey>>(target)) {
        return null;
    }
    const instance: borrow<Instance> = program.instance(target);
    const item = frame.layout.routines.at(target);
    const run = tree.expressions.run(args);
    const suspended = instance.form.waits || instance.form.yields;
    const contract = callerLoan(program, frame.layout, instance.signature, suspended);
    const invocation = tree.expressions.add(
        new Invoke(
            item,
            run,
            !suspended && frame.layout.selection.failures.body(frame.layout.selection.bodies.instance(target)),
            contract,
        ),
    );
    const result = row.result;
    if (result === null) {
        return new Evaluate(invocation);
    }
    return new Assign(frame.name(result), invocation);
}

function argumentsOf(
    tree: mut<Tree>,
    ending: Ending,
    program: Program,
    code: Verified,
    id: OperationId,
): IdList<Expression> | null {
    const original = code.body.row(id).operation;
    if (!is<Call>(original)) {
        return null;
    }
    const frame = ending.frame;
    const row = frame.layout.selection.index.call(frame.uses.body, id, original);
    const target = row.target;
    const waits =
        is<Id<InstanceKey>>(target) && (program.instance(target).form.waits || program.instance(target).form.yields);
    let args = new IdList<Expression>();
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const input = code.body.taken(code.body.at(row.inputs, i));
        if (is<Id<Slot>>(input)) {
            const value = taken(tree, frame, program, input);
            if (value === null) {
                return null;
            }
            const slot = code.body.slot(input);
            if (i === 0 && is<MachineTarget>(target) && is<SliceAction>(target.operation)) {
                args.append(sliceBase(tree, program, slot, value));
            } else if (!waits && pointer(program, slot.type, slot.content, frame.layout)) {
                const place = tree.dereference(value);
                const address = tree.expressions.add(
                    new Address(place, slot.content.mutable(), !returnsInput(program, code, row, i)),
                );
                if (frame.uses.joint.lookup(input.position, 0) !== null) {
                    tree.joint.insert(address.position, 0, 1);
                }
                args.append(address);
            } else if (is<MachineTarget>(target)) {
                args.append(machineValue(tree, target, i, value));
            } else {
                args.append(value);
            }
        } else {
            const value =
                jobAt(tree, frame, program, id, i) ??
                argument(
                    tree,
                    frame,
                    program,
                    code,
                    new Position(row, i, input, waits || returnsInput(program, code, row, i)),
                );
            if (value === null) {
                return null;
            }
            args.append(value);
        }
    }
    const selected: borrow<Selection> = frame.layout.selection;
    if (is<SlotTarget>(target)) {
        if (row.inputs.count === 0) {
            return null;
        }
        const receiver = code.body.taken(code.body.at(row.inputs, 0));
        if (!is<Id<Slot>>(receiver)) {
            return null;
        }
        const key = program.requirementAt(code.body.slot(receiver).type, target.position);
        if (frame.layout.requirementExecutor(key)) {
            callerArgument(tree, args);
        }
    }
    if (is<Id<InstanceKey>>(target) && bodyExecutor(selected, selected.bodies.instance(target))) {
        callerArgument(tree, args);
    }
    if (is<ValueTarget>(target)) {
        const value = callableType(program, code, target.callee);
        if (value !== null && valueExecutor(selected, value)) {
            callerArgument(tree, args);
        }
    }
    if (is<Id<ExternalKey>>(target) && externalExecutor(program, target)) {
        if (selected.driver.executor === null) {
            return null;
        }
        callerArgument(tree, args);
    }
    return move(args);
}

function callable(
    tree: mut<Tree>,
    ending: Ending,
    program: Program,
    code: Verified,
    callee: Taken,
): Id<Expression> | null {
    const frame = ending.frame;
    if (is<Id<Slot>>(callee) && program.callableOnce(code.body.slot(callee).type)) {
        const binding = frame.name(callee);
        const prepared = tree.place(binding, true, true);
        return tree.bindings.at(binding).manual ? tree.dereference(prepared) : prepared;
    }
    const value = taken(tree, frame, program, callee);
    if (value === null) {
        return null;
    }
    let fn = value;
    if (is<Id<Slot>>(callee)) {
        const slot = code.body.slot(callee);
        if (pointer(program, slot.type, slot.content, frame.layout)) {
            fn = tree.dereference(value);
        }
    }
    return fn;
}
