import { Id } from "@base/identity/id";
import type { Verified } from "@core/bodies/verified";
import { BuiltInTarget, type Call, SlotTarget, ValueTarget } from "@core/operations/call";
import { AbsentConstant, CallableConstant, type ConstantId, ScalarConstant } from "@core/storage/constant";
import type { ExternalKey, InstanceKey } from "@core/storage/key";
import { Input } from "@core/storage/signature";
import type { Slot } from "@core/storage/slot";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindUnion } from "@types/domains/domains";
import { pointer } from "../../layout/loan.js";
import { requirement } from "../../selection/structs.js";
import { Address, type Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { Forms } from "../types/typing.js";
import { constant, stable } from "../values/constant.js";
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
        const layout = program.rows.interfaceLayout(code.body.rows.slots.at(receiver).type);
        if (layout === null) return null;
        const signature = requirement(program, layout, target.position, null);
        if (signature === null) return null;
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
        if (!target.operation.inputs.at(at.index).read()) return constant(tree, new Forms(program, frame.layout), at.id);
    } else {
        const input = parameter(program, code, at);
        if (input === null || input.content.mutable()) return null;
        if (input.content.owned()) return constant(tree, new Forms(program, frame.layout), at.id);
        if (program.types.kind(input.type).same(kindUnion)) {
            const owner = stable(tree, new Forms(program, frame.layout), at.id);
            if (owner === null) return null;
            return lendUnion(tree, frame, program, input.type, owner);
        }
        if (!pointer(program, input.type, input.content, frame.layout)) return constant(tree, new Forms(program, frame.layout), at.id);
    }
    const place = stable(tree, new Forms(program, frame.layout), at.id);
    if (place === null) return null;
    return tree.expressions.add(new Address(place, false, !at.waits));
}
