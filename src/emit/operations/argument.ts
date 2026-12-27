import { readPassing, type TypeId } from "@types/rows/type-rows";
import { Id } from "@base/identity/id";
import type { Verified } from "@core/bodies/verified";
import { BuiltInTarget, type Call, SlotTarget, ValueTarget } from "@core/operations/call";
import { AbsentConstant, CallableConstant, type ConstantId, ScalarConstant, TextConstant } from "@core/storage/constant";
import type { ExternalKey, InstanceKey } from "@core/storage/key";
import { Input } from "@core/storage/signature";
import type { Slot } from "@core/storage/slot";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindUnion } from "@types/domains/domains";
import { pointer, lends, lendsInput } from "../../layout/loan.js";
import { Address, type Expression } from "../../tree/expression.js";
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
    if (is<ValueTarget>(target)) {
        const callee = target.callee;
        if (is<Id<Slot>>(callee)) {
            const row = program.types.input(code.body.rows.slots.at(callee).type, at.index);
            return new Input(row.type, row.access);
        }
        const fn = program.rows.constants.at(callee);
        if (!is<CallableConstant>(fn)) return null;
        const row = program.types.input(fn.type, at.index);
        return new Input(row.type, row.access);
    }
    if (is<SlotTarget>(target)) {
        const receiver = code.body.rows.taken.at(code.body.rows.pool.at(at.call.inputs, 0));
        if (!is<Id<Slot>>(receiver)) return null;
        const type = code.body.rows.slots.at(receiver).type;
        const key = program.rows.requirementAt(type, target.position);
        const signature = program.rows.requirements.at(key).signature;
        return program.rows.inputs.at(program.rows.pool.at(signature.inputs, at.index));
    }
    if (!is<Id<InstanceKey>>(target) && !is<Id<ExternalKey>>(target)) return null;
    const signature = is<Id<InstanceKey>>(target) ? program.rows.instances.at(target).signature : program.rows.externals.at(target).signature;
    return program.rows.inputs.at(program.rows.pool.at(signature.inputs, at.index));
}

export function argument(tree: mut<Tree>, frame: Frame, program: Program, code: Verified, at: Position): Id<Expression> | null {
    const target = at.call.target;
    const row = program.rows.constants.at(at.id);
    if (is<ScalarConstant | AbsentConstant>(row)) return constant(tree, new Forms(program, frame.layout), at.id);
    if (is<BuiltInTarget>(target)) {
        if (at.index === 1 && is<TextConstant>(row)) {
            const scalar = scalarNeedle(target.operation, row.value);
            if (scalar !== null) return tree.expressions.add(scalar);
        }
        if (!target.operation.inputs.at(at.index).read()) return constant(tree, new Forms(program, frame.layout), at.id);
        return addressOfConstant(tree, frame, program, at.id, !at.waits);
    }
    const input = parameter(program, code, at);
    if (input === null || input.content.mutable()) return null;
    if (input.content.owned()) return constant(tree, new Forms(program, frame.layout), at.id);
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
export function readConstant(tree: mut<Tree>, frame: Frame, program: Program, read: ConstantRead): Id<Expression> | null {
    if (program.types.kind(read.type).same(kindUnion)) {
        const owner = stable(tree, new Forms(program, frame.layout), read.id);
        if (owner === null) return null;
        return lendUnion(tree, frame, program, read.type, owner);
    }
    if (!pointer(program, read.type, readPassing, frame.layout)) return constant(tree, new Forms(program, frame.layout), read.id);
    return addressOfConstant(tree, frame, program, read.id, read.reference);
}

function addressOfConstant(tree: mut<Tree>, frame: Frame, program: Program, id: ConstantId, reference: boolean): Id<Expression> | null {
    const place = stable(tree, new Forms(program, frame.layout), id);
    if (place === null) return null;
    return tree.expressions.add(new Address(place, false, reference));
}

export function returnsInput(program: Program, code: Verified, call: Call, index: uint32): boolean {
    const target = call.target;
    if (is<Id<InstanceKey>>(target)) return lendsInput(program, program.rows.instances.at(target).signature, index);
    if (is<ValueTarget>(target)) {
        const callee = target.callee;
        if (is<Id<Slot>>(callee)) return lends(program.types.resultBinding(code.body.rows.slots.at(callee).type), false, index);
        const fn = program.rows.constants.at(callee);
        return is<CallableConstant>(fn) && lends(program.types.resultBinding(fn.type), false, index);
    }
    if (is<SlotTarget>(target) && index !== 0) {
        const receiver = code.body.rows.taken.at(code.body.rows.pool.at(call.inputs, 0));
        if (!is<Id<Slot>>(receiver)) return false;
        const key = program.rows.requirementAt(code.body.rows.slots.at(receiver).type, target.position);
        return lendsInput(program, program.rows.requirements.at(key).signature, index);
    }
    return false;
}
