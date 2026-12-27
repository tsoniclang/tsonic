import { neverFails } from "@core/bodies/verified";
import type { Origin } from "@core/storage/origin";
import type { BodyForm } from "@core/bodies/function";
import type { TypeId } from "@types/rows/type-rows";
import { Id } from "@base/identity/id";
import type { CallableConstant } from "@core/storage/constant";
import type { InstanceKey } from "@core/storage/key";
import type { Forms } from "../types/typing.js";
import { Instance, type Closure } from "@core/bodies/function";
import { placeText } from "../frame/link.js";
import { is, type borrow } from "@platform/core";
import type { Program } from "@program/rows/program";
import { concat } from "../../platform/format.js";
import { moduleName } from "../../selection/modules.js";
import { arrowPath, externalName, functionName } from "../../selection/names.js";
import { FunctionValue, TaskStart } from "../../tree/expression.js";

export function invocationEffect(forms: Forms, body: Instance | Closure): TaskStart | boolean {
    if (is<Instance>(body)) {
        return effect(forms, body.form, !body.code.effect().same(neverFails), body.signature.result, body.origin);
    }
    return effect(forms, body.form, !body.code.effect().same(neverFails), body.signature.result, body.origin);
}

export function plain(forms: Forms, row: CallableConstant): FunctionValue {
    const program: borrow<Program> = forms.program;
    const target = row.target;
    const count = program.types.parameterCount(row.type);
    if (is<Id<InstanceKey>>(target)) {
        const instance: borrow<Instance> = program.instance(target);
        const home = concat("crate::", concat(moduleName(instance.module), "::"));
        return new FunctionValue(arrowPath(row.type), concat(home, functionName(target)), count, invocationEffect(forms, instance));
    }
    const external = program.external(target);
    return new FunctionValue(arrowPath(row.type), concat("crate::", externalName(target)), count, external.rules.effects.mayFail);
}

function effect(forms: Forms, form: BodyForm, fails: boolean, result: TypeId, origin: Origin): TaskStart | boolean {
    if (form.yields) return false;
    if (!form.waits) return fails;
    const output = forms.program.types.argument(result, 0);
    return new TaskStart(placeText(forms.program, origin), forms.layout.releasePolicy(output));
}
