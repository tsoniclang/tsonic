import type { Selection } from "@program/targets/control/select";
import { bodyExecutor, externalExecutor, valueExecutor } from "../../layout/driver.js";
import { Arity } from "../../tree/type.js";
import type { BodyForm } from "@core/bodies/function";
import type { TypeId } from "@types/rows/type-rows";
import { Id } from "@base/identity/id";
import type { CallableConstant } from "@core/storage/constant";
import type { InstanceKey } from "@core/storage/key";
import type { Forms } from "../types/typing.js";
import { Instance, type Closure } from "@core/bodies/function";
import { is, type borrow, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { concat } from "../../platform/format.js";
import { routinePath } from "../../selection/members.js";
import { arrowPath, externalName } from "../../selection/names.js";
import { FunctionValue, TaskStart } from "../../tree/expression.js";

export function invocationEffect(forms: Forms, body: Instance | Closure, number: uint32): TaskStart | boolean {
    if (is<Instance>(body)) {
        return effect(forms, body.form, number, body.signature.result);
    }
    return effect(forms, body.form, number, body.signature.result);
}

export function plain(forms: Forms, row: CallableConstant): FunctionValue {
    const program: borrow<Program> = forms.program;
    const target = row.target;
    const count = program.types.parameterCount(row.type);
    let direct = forms.layout.arrow(program, row.type);
    const selection: borrow<Selection> = forms.layout.selection;
    const receives = valueExecutor(selection, row.type);
    if (is<Id<InstanceKey>>(target)) {
        const instance: borrow<Instance> = program.instance(target);
        const path = routinePath(forms.layout.routines.at(target));
        const body = selection.facts.bodies.instance(target);
        direct.independent = forms.layout.environments.independent(row.type, body);
        const arity = new Arity(count, receives, bodyExecutor(selection, body));
        return new FunctionValue(arrowPath(row.type), path, arity, invocationEffect(forms, instance, body), direct);
    }
    const external = program.external(target);
    const inputs = new Arity(count, receives, externalExecutor(program, target));
    return new FunctionValue(
        arrowPath(row.type),
        concat("crate::", externalName(target)),
        inputs,
        external.rules.effects.mayFail,
        direct,
    );
}

function effect(forms: Forms, form: BodyForm, number: uint32, result: TypeId): TaskStart | boolean {
    if (form.yields) {
        return false;
    }
    const selected: borrow<Selection> = forms.layout.selection;
    if (!form.waits) {
        return selected.facts.failures.body(number);
    }
    const output = forms.program.types.argument(result, 0);
    return new TaskStart(forms.layout.releasePolicy(output), bodyExecutor(selected, number));
}
