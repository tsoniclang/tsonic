import { Id } from "@base/identity/id";
import type { Verified } from "@core/bodies/verified";
import { type Call, SlotTarget, ValueTarget } from "@core/operations/call";
import { CallableConstant } from "@core/storage/constant";
import type { Taken } from "@core/storage/place";
import type { Slot } from "@core/storage/slot";
import { is } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Layout } from "./layout.js";
import type { TypeId } from "@types/rows/type-rows";

export function callableType(program: Program, code: Verified, value: Taken): TypeId | null {
    if (is<Id<Slot>>(value)) {
        return code.body.slot(value).type;
    }
    const fn = program.value(value);
    return is<CallableConstant>(fn) ? fn.type : null;
}

// A known operation can be infallible even when the table has a Result.
export function plainTable(program: Program, layout: Layout, code: Verified, call: Call): boolean {
    const target = call.target;
    if (is<ValueTarget>(target)) {
        const type = callableType(program, code, target.callee);
        return type !== null && layout.plainArrow(program, type);
    }
    if (!is<SlotTarget>(target)) {
        return false;
    }
    const receiver = code.body.taken(code.body.at(call.inputs, 0));
    if (!is<Id<Slot>>(receiver)) {
        return false;
    }
    return layout.plainMethod(program, program.requirementAt(code.body.slot(receiver).type, target.position));
}
