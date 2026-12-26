import type { Taken } from "@core/storage/place";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import type { OperationId } from "@core/operations/operation";
import { concat } from "../../platform/format.js";
import { pointer } from "../../layout/loan.js";
import { TextConstant, PatternConstant, AggregateConstant, FilledConstant, type ConstantId } from "@core/storage/constant";
import type { Slot } from "@core/storage/slot";
import { sharedFunction } from "../values/shared.js";
import { builtUnknown } from "@types/builtins/operations";
import { unknownCall } from "../values/unknown.js";
import { patternFunction } from "../values/pattern.js";
import { textFunction } from "../values/text.js";
import { mapFunction } from "./map.js";
import { listFunction } from "./list.js";
import { builtError, builtRewrite, builtRewriteAll } from "@types/builtins/operations";
import { type Target, SlotTarget, ValueTarget, BuiltInTarget, Call } from "@core/operations/call";
import type { ExternalKey, InstanceKey } from "@core/storage/key";
import { is, move, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { moduleName } from "../../selection/modules.js";
import { externalName, functionName } from "../../selection/names.js";
import { Rewrite, Dispatch, Indirect, Address, Builtin, Load, type Expression, Invoke, TextValue } from "../../tree/expression.js";
import { Assign, Evaluate, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Ending } from "../releases/ending.js";
import { placeText } from "../frame/link.js";
import { taken } from "../slots/operand.js";

export function call(tree: mut<Tree>, ending: Ending, program: Program, code: Verified, id: OperationId): Statement | null {
    const frame = ending.frame;
    const operation = code.body.rows.operations.at(id);
    const row = operation.operation;
    if (!is<Call>(row)) return null;
    const target = row.target;
    if (is<BuiltInTarget>(target)) return builtin(tree, ending, program, code, id);
    let args = argumentsOf(tree, ending, program, code, row);
    if (args === null) return null;
    if (is<SlotTarget>(target)) {
        if (row.inputs.count === 0) return null;
        const run = tree.expressions.run(args);
        const result = tree.expressions.add(new Dispatch(target.position, run, code.facts.operations.at(id).fails));
        const slot = row.result;
        return slot === null ? new Evaluate(result) : new Assign(frame.name(slot), result);
    }
    if (is<ValueTarget>(target)) {
        const fn = callable(tree, ending, program, code, target.callee);
        if (fn === null) return null;
        const run = tree.expressions.run(args);
        const result = tree.expressions.add(new Indirect(fn, run, code.facts.operations.at(id).fails));
        const slot = row.result;
        return slot === null ? new Evaluate(result) : new Assign(frame.name(slot), result);
    }
    return direct(tree, ending, program, row, args);
}

function direct(tree: mut<Tree>, ending: Ending, program: Program, row: Call, args: IdList<Expression>): Statement | null {
    const frame = ending.frame;
    const target = row.target;
    if (is<Id<ExternalKey>>(target)) {
        const path = concat("crate::", externalName(target));
        const values = tree.expressions.run(args);
        const fails = program.rows.externals.at(target).rules.effects.mayFail;
        const native = tree.expressions.add(new Builtin(path, values, fails));
        const slot = row.result;
        if (slot === null) return new Evaluate(native);
        return new Assign(frame.name(slot), native);
    }
    if (!is<Id<InstanceKey>>(target)) return null;
    const instance = program.rows.instances.at(target);
    const module = moduleName(instance.module);
    const run = tree.expressions.run(args);
    const invocation = tree.expressions.add(new Invoke(module, functionName(target), run, !instance.form.waits && !instance.form.yields && instance.code.facts.fails));
    const result = row.result;
    if (result === null) return new Evaluate(invocation);
    return new Assign(frame.name(result), invocation);
}

function argumentsOf(tree: mut<Tree>, ending: Ending, program: Program, code: Verified, row: Call): IdList<Expression> | null {
    const frame = ending.frame;
    const target = row.target;
    const waits = is<Id<InstanceKey>>(target) && (program.rows.instances.at(target).form.waits || program.rows.instances.at(target).form.yields);
    let args = new IdList<Expression>();
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        const input = code.body.rows.taken.at(code.body.rows.pool.at(row.inputs, i));
        const value = taken(tree, frame, program, input);
        if (value === null) return null;
        if (is<Id<Slot>>(input)) {
            const slot = code.body.rows.slots.at(input);
            if (!waits && pointer(program, slot.type, slot.content)) {
                const place = tree.expressions.add(new Load(value));
                args.append(tree.expressions.add(new Address(place, slot.content.mutable(), true)));
            } else args.append(value);
        } else if (constantLoan(program, target, input, i)) {
            if (waits) return null;
            args.append(tree.expressions.add(new Address(value, false, true)));
        } else args.append(value);
    }
    return move(args);
}

function constantLoan(program: Program, target: Target, id: ConstantId, index: uint32): boolean {
    if (is<BuiltInTarget>(target)) {
        const row = program.rows.constants.at(id);
        return target.operation.inputs.at(index).read() && (is<TextConstant>(row) || is<PatternConstant>(row)
            || is<AggregateConstant>(row) || is<FilledConstant>(row));
    }
    if (!is<Id<InstanceKey>>(target) && !is<Id<ExternalKey>>(target)) return false;
    const signature = is<Id<InstanceKey>>(target) ? program.rows.instances.at(target).signature : program.rows.externals.at(target).signature;
    const input = program.rows.inputs.at(program.rows.pool.at(signature.inputs, index));
    return pointer(program, input.type, input.content);
}

function callable(tree: mut<Tree>, ending: Ending, program: Program, code: Verified, callee: Taken): Id<Expression> | null {
    const frame = ending.frame;
    const value = taken(tree, frame, program, callee);
    if (value === null) return null;
    let fn = value;
    if (is<Id<Slot>>(callee)) {
        const slot = code.body.rows.slots.at(callee);
        if (pointer(program, slot.type, slot.content)) fn = tree.expressions.add(new Load(value));
    }
    return fn;
}

function builtin(tree: mut<Tree>, ending: Ending, program: Program, code: Verified, id: OperationId): Statement | null {
    const frame = ending.frame;
    const operation = code.body.rows.operations.at(id);
    const row = operation.operation;
    if (!is<Call>(row)) return null;
    const target = row.target;
    let args = argumentsOf(tree, ending, program, code, row);
    if (args === null) return null;
    if (is<BuiltInTarget>(target) && target.operation.same(builtError)) {
        const slot = row.result;
        if (slot === null) return null;
        args.append(tree.expressions.add(new TextValue(placeText(program, operation.origin), false)));
        const parts = tree.expressions.run(args);
        const made = tree.expressions.add(new Builtin("tsonic_runtime::Failure::new", parts, false));
        return new Assign(frame.name(slot), made);
    }
    if (is<BuiltInTarget>(target)) {
        if (target.operation.family.same(builtUnknown.family)) {
            const result = row.result;
            const op = unknownCall(tree, program, target, args);
            if (result === null || op === null) return null;
            return new Assign(frame.name(result), tree.expressions.add(op));
        }
        if (target.operation.same(builtRewrite) || target.operation.same(builtRewriteAll)) {
            const result = row.result;
            if (result === null || row.inputs.count !== 3) return null;
            const values = tree.expressions.run(args);
            const rewrite = new Rewrite(values, target.operation.same(builtRewriteAll), code.facts.operations.at(id).fails);
            return new Assign(frame.name(result), tree.expressions.add(rewrite));
        }
        const pattern = patternFunction(target.operation, row.inputs.count);
        const text = pattern === null ? textFunction(target.operation, row.inputs.count) : pattern;
        const releasing = ending.inputs.at(id.position) !== 0;
        const policy: uint32 = ending.exits.shortensThrows(id) ? 2 : releasing ? 1 : 0;
        const resource = text === null ? sharedFunction(target.operation, releasing, ending.inputs.at(id.position) === 2) : text;
        const other = resource === null ? mapFunction(program, target, policy) : resource;
        const name = other === null ? listFunction(program, code, row, target, policy) : other;
        if (name === null) return null;
        const fails = target.operation.fails(row.inputs.count);
        if (fails) args.append(tree.expressions.add(new TextValue(placeText(program, operation.origin), false)));
        const values = tree.expressions.run(args);
        const call = tree.expressions.add(new Builtin(name, values, fails || policy === 2));
        const slot = row.result;
        if (slot === null) return new Evaluate(call);
        return new Assign(frame.name(slot), call);
    }
    return null;
}
