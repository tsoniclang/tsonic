import { machineValue } from "../../machine/call.js";
import { MachineTarget } from "@core/operations/machine";
import type { OperationId } from "@core/operations/operation";
import { callableType } from "../../layout/deliveries.js";
import { readPassing, type TypeId } from "@types/rows/type-rows";
import { Id } from "@base/identity/id";
import type { Verified } from "@core/bodies/verified";
import { BuiltInTarget, type Call, SlotTarget, ValueTarget } from "@core/operations/call";
import {
    CallableConstant,
    AbsentConstant,
    type Constant,
    type ConstantId,
    ScalarConstant,
    TextConstant,
} from "@core/storage/constant";
import type { ExternalKey, InstanceKey } from "@core/storage/key";
import { Input } from "@core/storage/signature";
import type { Slot } from "@core/storage/slot";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindUnion } from "@types/domains/domains";
import { pointer, lends, lendsInput } from "../../layout/loan.js";
import { ArrowForm } from "../../tree/type.js";
import { plain } from "../adapters/plain.js";
import { Address, FunctionValue, type Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { Forms } from "../types/typing.js";
import { constant, stable } from "../values/constant.js";
import { scalarNeedle } from "../values/text.js";
import { lendUnion } from "../values/union.js";

export class Position implements ImplicitlyCopyable {
    readonly call: Call;
    readonly index: uint32;
    readonly id: ConstantId;
    readonly waits: boolean;

    constructor(call: Call, index: uint32, id: ConstantId, waits: boolean) {
        this.call = call;
        this.index = index;
        this.id = id;
        this.waits = waits;
    }
}

function parameter(program: Program, code: Verified, at: Position): Input | null {
    const target = at.call.target;
    if (is<SlotTarget>(target)) {
        const receiver = code.body.taken(code.body.at(at.call.inputs, 0));
        if (!is<Id<Slot>>(receiver)) {
            return null;
        }
        const type = code.body.slot(receiver).type;
        const key = program.requirementAt(type, target.position);
        const signature = program.requirement(key).signature;
        return program.input(program.at(signature.inputs, at.index));
    }
    if (!is<Id<InstanceKey>>(target) && !is<Id<ExternalKey>>(target)) {
        return null;
    }
    const signature = is<Id<InstanceKey>>(target)
        ? program.instance(target).signature
        : program.external(target).signature;
    return program.input(program.at(signature.inputs, at.index));
}

export function jobAt(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    operation: OperationId,
    input: uint32,
): Id<Expression> | null {
    const value = frame.layout.environments.namedJob(frame.uses.body, operation.position, input);
    if (value === null) {
        return null;
    }
    const row = program.value(new Id<Constant>(value));
    if (!is<CallableConstant>(row)) {
        return null;
    }
    const item = plain(new Forms(program, frame.layout), row);
    const form = new ArrowForm(false, "job", false, false, false);
    return tree.expressions.add(new FunctionValue(item.alias, item.path, item.arity, item.effect, form));
}

export function argument(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    code: Verified,
    at: Position,
): Id<Expression> | null {
    const target = at.call.target;
    if (is<MachineTarget>(target)) {
        const value = constant(tree, new Forms(program, frame.layout), at.id);
        return value === null ? null : machineValue(tree, target, at.index, value);
    }
    const row = program.value(at.id);
    if (is<ScalarConstant | AbsentConstant>(row)) {
        return constant(tree, new Forms(program, frame.layout), at.id);
    }
    if (is<BuiltInTarget>(target)) {
        if (at.index === 1 && is<TextConstant>(row)) {
            const scalar = scalarNeedle(target.operation, row.value);
            if (scalar !== null) {
                return tree.expressions.add(scalar);
            }
        }
        if (!target.operation.inputs.at(at.index).read()) {
            return constant(tree, new Forms(program, frame.layout), at.id);
        }
        return addressOfConstant(tree, frame, program, at.id, !at.waits);
    }
    if (is<ValueTarget>(target)) {
        const type = callableType(program, code, target.callee);
        if (type === null) {
            return null;
        }
        const access = program.types.parameterAccess(type, at.index);
        if (access.mutable()) {
            return null;
        }
        if (access.owned()) {
            return constant(tree, new Forms(program, frame.layout), at.id);
        }
        const parameterType = program.types.parameterType(type, at.index);
        return readConstant(tree, frame, program, new ConstantRead(parameterType, at.id, !at.waits));
    }
    const input = parameter(program, code, at);
    if (input === null || input.content.mutable()) {
        return null;
    }
    if (input.content.owned()) {
        return constant(tree, new Forms(program, frame.layout), at.id);
    }
    return readConstant(tree, frame, program, new ConstantRead(input.type, at.id, !at.waits));
}

export class ConstantRead implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly id: ConstantId;
    readonly reference: boolean;

    constructor(type: TypeId, id: ConstantId, reference: boolean) {
        this.type = type;
        this.id = id;
        this.reference = reference;
    }
}

// A read slot and an input both lend the same stable constant. Only the
// immediate call ABI expects a Rust reference instead of a stored pointer.
export function readConstant(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    read: ConstantRead,
): Id<Expression> | null {
    if (program.types.kind(read.type).same(kindUnion)) {
        const owner = stable(tree, new Forms(program, frame.layout), read.id);
        if (owner === null) {
            return null;
        }
        return lendUnion(tree, frame, program, read.type, owner);
    }
    if (!pointer(program, read.type, readPassing, frame.layout)) {
        return constant(tree, new Forms(program, frame.layout), read.id);
    }
    return addressOfConstant(tree, frame, program, read.id, read.reference);
}

function addressOfConstant(
    tree: mut<Tree>,
    frame: Frame,
    program: Program,
    id: ConstantId,
    reference: boolean,
): Id<Expression> | null {
    const place = stable(tree, new Forms(program, frame.layout), id);
    if (place === null) {
        return null;
    }
    return tree.expressions.add(new Address(place, false, reference));
}

export function returnsInput(program: Program, code: Verified, call: Call, index: uint32): boolean {
    const target = call.target;
    if (is<Id<InstanceKey>>(target)) {
        return lendsInput(program, program.instance(target).signature, index);
    }
    if (is<ValueTarget>(target)) {
        const type = callableType(program, code, target.callee);
        return type !== null && lends(program.types.resultBinding(type), false, index);
    }
    if (is<SlotTarget>(target) && index !== 0) {
        const receiver = code.body.taken(code.body.at(call.inputs, 0));
        if (!is<Id<Slot>>(receiver)) {
            return false;
        }
        const key = program.requirementAt(code.body.slot(receiver).type, target.position);
        return lendsInput(program, program.requirement(key).signature, index);
    }
    return false;
}
