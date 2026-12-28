import type { Origin } from "@core/storage/origin";
import type { BodyForm } from "@core/bodies/function";
import type { TypeId } from "@types/rows/type-rows";
import { Id } from "@base/identity/id";
import type { CallableConstant } from "@core/storage/constant";
import type { InstanceKey } from "@core/storage/key";
import type { Forms } from "../types/typing.js";
import { Instance, type Closure } from "@core/bodies/function";
import { placeText } from "../frame/link.js";
import { is, type borrow, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { concat } from "../../platform/format.js";
import { routinePath } from "../../selection/members.js";
import { arrowPath, externalName } from "../../selection/names.js";
import { FunctionValue, TaskStart } from "../../tree/expression.js";

export function invocationEffect(forms: Forms, body: Instance | Closure, number: uint32): TaskStart | boolean {
    if (is<Instance>(body)) {
        return effect(forms, body.form, forms.layout.selection.failures.body(number), body.signature.result, body.origin);
    }
    return effect(forms, body.form, forms.layout.selection.failures.body(number), body.signature.result, body.origin);
}

export function plain(forms: Forms, row: CallableConstant): FunctionValue {
    const program: borrow<Program> = forms.program;
    const target = row.target;
    const count = program.types.parameterCount(row.type);
    const direct = forms.layout.plainArrow(program, row.type);
    if (is<Id<InstanceKey>>(target)) {
        const instance: borrow<Instance> = program.instance(target);
        const path = routinePath(forms.layout.routines.at(target));
        return new FunctionValue(arrowPath(row.type), path, count, invocationEffect(forms, instance, forms.layout.selection.bodies.instance(target)), direct);
    }
    const external = program.external(target);
    return new FunctionValue(arrowPath(row.type), concat("crate::", externalName(target)), count, external.rules.effects.mayFail, direct);
}

function effect(forms: Forms, form: BodyForm, fails: boolean, result: TypeId, origin: Origin): TaskStart | boolean {
    if (form.yields) return false;
    if (!form.waits) return fails;
    const output = forms.program.types.argument(result, 0);
    return new TaskStart(placeText(forms.program, origin), forms.layout.releasePolicy(output));
}
