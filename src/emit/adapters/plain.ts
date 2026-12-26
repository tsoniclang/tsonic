import { Id } from "@base/identity/id";
import type { CallableConstant } from "@core/storage/constant";
import type { InstanceKey } from "@core/storage/key";
import type { Forms } from "../types/typing.js";
import type { Instance, Closure } from "@core/bodies/function";
import { placeText } from "../frame/link.js";
import { is, type borrow } from "@platform/core";
import type { Program } from "@program/rows/program";
import { concat } from "../../platform/format.js";
import { moduleName } from "../../selection/modules.js";
import { arrowPath, externalName, functionName } from "../../selection/names.js";
import { FunctionValue, TaskStart } from "../../tree/expression.js";

export function invocationEffect(forms: Forms, body: Instance | Closure): TaskStart | boolean {
    if (body.form.yields) return false;
    if (!body.form.waits) return body.code.facts.fails;
    const output = forms.program.types.argument(body.signature.result, 0);
    return new TaskStart(placeText(forms.program, body.origin), forms.layout.releasePolicy(output));
}

export function plain(forms: Forms, row: CallableConstant): FunctionValue {
    const program: borrow<Program> = forms.program;
    const target = row.target;
    const count = program.types.parameterCount(row.type);
    if (is<Id<InstanceKey>>(target)) {
        const instance = program.rows.instances.at(target);
        const home = concat("crate::", concat(moduleName(instance.module), "::"));
        return new FunctionValue(arrowPath(row.type), concat(home, functionName(target)), count, invocationEffect(forms, instance));
    }
    const external = program.rows.externals.at(target);
    return new FunctionValue(arrowPath(row.type), concat("crate::", externalName(target)), count, external.rules.effects.mayFail);
}
