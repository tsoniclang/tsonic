import type { Selection } from "@program/targets/selection/selection";
import { bodyExecutor, callerArgument, externalExecutor, valueExecutor } from "../../machine/driver.js";
import { MachineTarget, SliceAction } from "@core/operations/machine";
import { machineCall, machineValue } from "../../machine/call.js";
import { viewPath } from "../../layout/view.js";
import { roleAcknowledged } from "@core/storage/origin";
import { releasedElement } from "@program/types/type-contents";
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
import { atomicCall, sharedFunction } from "../values/shared.js";
import { Forms } from "../types/typing.js";
import { lift } from "../values/union.js";
import { builtCharCode, builtCode8, builtCode16, builtFound, builtStart, builtByteCount, builtIsEmpty, builtContains, builtPart, builtPartToChange, builtPop, builtGet, builtReplace, builtTake } from "@types/builtins/operations";
import { unknownCall } from "../values/unknown.js";
import { patternFunction } from "../values/pattern.js";
import { textFunction, textMethod, walkMethod } from "../values/text.js";
import { mapFunction } from "./map.js";
import { listFunction, listMethod, sliceBase } from "./list.js";
import { builtRegExp, builtError, builtNativeError, builtRewrite, builtRewriteAll } from "@types/builtins/operations";
import { SlotTarget, ValueTarget, BuiltInTarget, Call } from "@core/operations/call";
import type { ExternalKey, InstanceKey } from "@core/storage/key";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { arrowPath, externalName, externalWalk } from "../../selection/names.js";
import { smallLiteral } from "../../tree/literal.js";
import { rustEqual } from "../../tree/operator.js";
import { ArrowForm, Type } from "../../tree/type.js";
import { Cast, NarrowCode, Binary, NativeField, Rewrite, Dispatch, Indirect, Address, Builtin, type Expression, Invoke, TextValue } from "../../tree/expression.js";
import { Assign, directSequence, Evaluate, runningIndependent, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Ending } from "../releases/ending.js";
import { placeText } from "../frame/link.js";
import { taken } from "../slots/operand.js";

// Use the established physical representation before registering any
// reads. The start of a byte walk has no operand in the generated code.
function observer(tree: mut<Tree>, ending: Ending, code: Verified, row: Call, target: BuiltInTarget): Assign | null {
    const frame = ending.frame;
    const result = row.result;
    if (result === null) return null;
    if (target.operation.same(builtStart) && frame.uses.walks.source(result) !== null) {
        const zero = tree.expressions.add(smallLiteral(new Type("usize", null, null, null), 0));
        return new Assign(frame.name(result), zero);
    }
    if (!target.operation.same(builtFound) && !target.operation.same(builtByteCount) && !target.operation.same(builtIsEmpty)) return null;
    const input = code.body.taken(code.body.at(row.inputs, 0));
    if (!is<Id<Slot>>(input)) return null;
    if (target.operation.same(builtFound)) {
        if (!frame.uses.presenceOnly(input.position)) return null;
        return new Assign(frame.name(result), tree.read(frame.name(input)));
    }
    if (!frame.uses.measured(input.position)) return null;
    const length = tree.read(frame.name(input));
    if (target.operation.same(builtByteCount)) return new Assign(frame.name(result), length);
    const zero = tree.expressions.add(smallLiteral(new Type("u32", null, null, null), 0));
    return new Assign(frame.name(result), tree.expressions.add(new Binary(length, rustEqual, zero)));
}

export function call(tree: mut<Tree>, ending: Ending, program: Program, code: Verified, id: OperationId): Statement | null {
    const frame = ending.frame;
    const operation = code.body.row(id);
    const row = operation.operation;
    if (!is<Call>(row)) return null;
    const target = row.target;
    if (is<BuiltInTarget>(target)) {
        const observed = observer(tree, ending, code, row, target);
        if (observed !== null) return observed;
        return builtin(tree, ending, program, code, id);
    }
    let args = argumentsOf(tree, ending, program, code, id);
    if (args === null) return null;
    if (is<MachineTarget>(target)) return machineCall(tree, ending, program, id, args);
    const fails = plainTable(program, frame.layout, code, row)
        ? null : frame.layout.selection.failures.operation(program, frame.uses.body, id);
    if (is<SlotTarget>(target)) {
        if (row.inputs.count === 0) return null;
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
        if (fn === null) return null;
        const run = tree.expressions.run(args);
        const type = callableType(program, code, target.callee);
        if (type === null) return null;
        const callee = target.callee;
        const job = is<Id<Slot>>(callee) && frame.layout.environments.job(frame.uses.body, callee.position);
        let indirect = new Indirect(fn, run, job ? fails ?? false : fails);
        indirect.form = job ? new ArrowForm(false, "job", false, false, false) : frame.layout.arrow(program, type);
        if (!job) tree.usage.invoke(arrowPath(type));
        const result = tree.expressions.add(indirect);
        const slot = row.result;
        return slot === null ? new Evaluate(result) : new Assign(frame.name(slot), result);
    }
    if (is<Id<ExternalKey>>(target) && program.external(target).rules.unsafe && !operation.origin.role.same(roleAcknowledged)) return null;
    return direct(tree, ending, program, row, args);
}

function direct(tree: mut<Tree>, ending: Ending, program: Program, row: Call, args: IdList<Expression>): Statement | null {
    const frame = ending.frame;
    const target = row.target;
    if (is<Id<ExternalKey>>(target)) {
        const slot = row.result;
        const mode: uint32 = slot === null ? 0 : frame.uses.localFrame(slot.position);
        const path = concat("crate::", mode === directSequence ? externalWalk(target) : externalName(target));
        const values = tree.expressions.run(args);
        const fails = program.external(target).rules.effects.mayFail;
        let call = new Builtin(path, values, fails);
        if (mode === runningIndependent) call.runningPath = concat("crate::", externalWalk(target));
        const native = tree.expressions.add(call);
        if (slot === null) return new Evaluate(native);
        return new Assign(frame.name(slot), native);
    }
    if (!is<Id<InstanceKey>>(target)) return null;
    const instance: borrow<Instance> = program.instance(target);
    const item = frame.layout.routines.at(target);
    const run = tree.expressions.run(args);
    const suspended = instance.form.waits || instance.form.yields;
    const contract = callerLoan(program, frame.layout, instance.signature, suspended);
    const invocation = tree.expressions.add(new Invoke(item, run, !suspended && frame.layout.selection.failures.body(target.position), contract));
    const result = row.result;
    if (result === null) return new Evaluate(invocation);
    return new Assign(frame.name(result), invocation);
}

function argumentsOf(tree: mut<Tree>, ending: Ending, program: Program, code: Verified, id: OperationId): IdList<Expression> | null {
    const row = code.body.row(id).operation;
    if (!is<Call>(row)) return null;
    const frame = ending.frame;
    const target = row.target;
    const waits = is<Id<InstanceKey>>(target) && (program.instance(target).form.waits || program.instance(target).form.yields);
    let args = new IdList<Expression>();
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const input = code.body.taken(code.body.at(row.inputs, i));
        if (is<Id<Slot>>(input)) {
            const value = taken(tree, frame, program, input);
            if (value === null) return null;
            const slot = code.body.slot(input);
            if (i === 0 && ((is<BuiltInTarget>(target) && (target.operation.same(builtPart) || target.operation.same(builtPartToChange))) ||
                (is<MachineTarget>(target) && is<SliceAction>(target.operation)))) {
                args.append(sliceBase(tree, program, slot, value));
            } else if (!waits && frame.uses.walks.source(input) === null && pointer(program, slot.type, slot.content, frame.layout)) {
                const place = tree.dereference(value);
                const address = tree.expressions.add(new Address(place, slot.content.mutable(), !returnsInput(program, code, row, i)));
                if (frame.uses.joint.lookup(input.position, 0) !== null) tree.joint.insert(address.position, 0, 1);
                args.append(address);
            } else if (is<MachineTarget>(target)) args.append(machineValue(tree, target, i, value));
            else args.append(value);
        } else {
            const value = jobAt(tree, frame, program, id, i) ?? argument(tree, frame, program, code, new Position(row, i, input, waits || returnsInput(program, code, row, i)));
            if (value === null) return null;
            args.append(value);
        }
    }
    const selected: borrow<Selection> = frame.layout.selection;
    if (is<SlotTarget>(target)) {
        if (row.inputs.count === 0) return null;
        const receiver = code.body.taken(code.body.at(row.inputs, 0));
        if (!is<Id<Slot>>(receiver)) return null;
        const key = program.requirementAt(code.body.slot(receiver).type, target.position);
        if (frame.layout.requirementExecutor(key)) callerArgument(tree, args);
    }
    if (is<Id<InstanceKey>>(target) &&
        bodyExecutor(selected, selected.bodies.instance(target))) callerArgument(tree, args);
    if (is<ValueTarget>(target)) {
        const value = callableType(program, code, target.callee);
        if (value !== null && valueExecutor(selected, value)) callerArgument(tree, args);
    }
    if (is<Id<ExternalKey>>(target) && externalExecutor(selected.driver, program, target)) {
        if (selected.driver.executor === null) return null;
        callerArgument(tree, args);
    }
    return move(args);
}

function callable(tree: mut<Tree>, ending: Ending, program: Program, code: Verified, callee: Taken): Id<Expression> | null {
    const frame = ending.frame;
    if (is<Id<Slot>>(callee) && program.callableOnce(code.body.slot(callee).type)) {
        const binding = frame.name(callee);
        const prepared = tree.place(binding, true, true);
        return tree.bindings.at(binding).manual ? tree.dereference(prepared) : prepared;
    }
    const value = taken(tree, frame, program, callee);
    if (value === null) return null;
    let fn = value;
    if (is<Id<Slot>>(callee)) {
        const slot = code.body.slot(callee);
        if (pointer(program, slot.type, slot.content, frame.layout)) fn = tree.dereference(value);
    }
    return fn;
}

function builtin(tree: mut<Tree>, ending: Ending, program: Program, code: Verified, id: OperationId): Statement | null {
    const frame = ending.frame;
    const operation = code.body.row(id);
    const row = operation.operation;
    if (!is<Call>(row)) return null;
    const target = row.target;
    let args = argumentsOf(tree, ending, program, code, id);
    if (args === null) return null;
    if (is<BuiltInTarget>(target) && target.operation.same(builtNativeError)) {
        const slot = row.result;
        if (slot === null || args.count() !== 1) return null;
        let parts = new IdList<Expression>();
        parts.append(tree.expressions.add(new NativeField(args.at(0), 0, false)));
        parts.append(tree.expressions.add(new TextValue(placeText(program, operation.origin), false)));
        const error = new Builtin("crate::ts0_io", tree.expressions.run(parts), false);
        return new Assign(frame.name(slot), tree.expressions.add(error));
    }
    if (is<BuiltInTarget>(target) && target.operation.same(builtError)) {
        const slot = row.result;
        if (slot === null) return null;
        const literal = args.count() === 1 && is<TextValue>(tree.expressions.at(args.at(0)));
        const path = literal ? "tsonic_runtime::literal_failure!" : "tsonic_runtime::Failure::new";
        args.append(tree.expressions.add(new TextValue(placeText(program, operation.origin), false)));
        const error = new Builtin(path, tree.expressions.run(args), false);
        return new Assign(frame.name(slot), tree.expressions.add(error));
    }
    if (is<BuiltInTarget>(target)) {
        const unknown = unknownCall(tree, program, target, args);
        if (unknown !== null) {
            const slot = row.result;
            if (slot === null) return null;
            return new Assign(frame.name(slot), tree.expressions.add(unknown));
        }
        if (target.operation.same(builtRewrite) || target.operation.same(builtRewriteAll)) {
            const result = row.result;
            if (result === null || row.inputs.count !== 3) return null;
            const callback = callableType(program, code, code.body.taken(code.body.at(row.inputs, 2)));
            if (callback === null) return null;
            const form = frame.layout.arrow(program, callback);
            const rewrite = new Rewrite(tree.expressions.run(args), target.operation.same(builtRewriteAll), code.fails(id), form);
            return new Assign(frame.name(result), tree.expressions.add(rewrite));
        }
        if (target.operation.same(builtRegExp) && row.inputs.count === 1) {
            const flags = tree.expressions.add(new TextValue("", true));
            args.append(tree.expressions.add(new Address(flags, false, true)));
        }
        const call = libraryCall(tree, ending, program, id, args);
        if (call === null) return null;
        const slot = row.result;
        if (slot === null) return new Evaluate(call);
        const op = target.operation;
        if (op.same(builtPop) || op.same(builtGet) || op.same(builtTake) || op.same(builtReplace)) {
            const element = program.types.argument(target.type, op.same(builtPop) ? 0 : 1);
            const output = code.body.slot(slot).type;
            return new Assign(frame.name(slot), lift(tree, new Forms(program, frame.layout), element, output, call));
        }
        return new Assign(frame.name(slot), call);
    }
    return null;
}

function libraryCall(tree: mut<Tree>, ending: Ending, program: Program, id: OperationId, args: mut<IdList<Expression>>): Id<Expression> | null {
    const code: borrow<Verified> = ending.code;
    const operation = code.body.row(id);
    const row = operation.operation;
    if (!is<Call>(row) || !is<BuiltInTarget>(row.target)) return null;
    const target = row.target;
    const policy = ending.inputs.at(id.position);
    const atomic = atomicCall(tree, program, target, args);
    if (atomic !== null) return atomic;
    const direct = listMethod(tree, program, target, args, policy);
    if (direct !== null) return direct;
    const result = row.result;
    const op = target.operation;
    if (op.same(builtCharCode)) return tree.expressions.add(new Cast(args.at(0), "u32"));
    if (op.same(builtCode8) || op.same(builtCode16)) {
        return tree.expressions.add(new NarrowCode(args.at(0), op.same(builtCode8), placeText(program, operation.origin)));
    }
    const step = walkMethod(tree, ending.frame, code, row, args);
    if (step !== null) return step;
    const presence = result !== null && ending.frame.uses.presenceOnly(result.position);
    const method = textMethod(tree, presence ? builtContains : target.operation, args);
    if (method !== null) return method;
    const pattern = patternFunction(target.operation, row.inputs.count);
    const path = pattern === null ? textFunction(target.operation, row.inputs.count) : pattern;
    const text = result !== null && ending.frame.uses.measured(result.position) ? "tsonic_runtime::position::slice_byte_count" : path;
    const resource = text === null ? sharedFunction(target.operation, policy !== 0, policy === 2) : text;
    const other = resource === null ? mapFunction(program, target, policy) : resource;
    const name = other === null ? listFunction(program, code, row, target, policy) : other;
    if (name === null) return null;
    const fails = target.operation.fails(row.inputs.count);
    if (fails) args.append(tree.expressions.add(new TextValue(placeText(program, operation.origin), false)));
    const values = tree.expressions.run(args);
    return tree.expressions.add(new Builtin(name, values, fails || (policy === 2 && releasedElement(program.types, row) !== null)));
}
