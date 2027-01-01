import { type SelectedBody, Host, Task, AsyncSequence, SequenceBody } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/publication/select";
import { bodyExecutor, externalExecutor, valueExecutor } from "../../layout/driver.js";
import { Arity } from "../../tree/type.js";
import { Id } from "@base/identity/id";
import type { ExternalId, InstanceId, InstanceKey } from "@core/storage/key";
import type { TypeId } from "@types/rows/type-rows";
import type { Forms } from "../types/typing.js";
import { is, type borrow } from "@platform/core";
import type { Program } from "@program/rows/program";
import { concat } from "../../platform/format.js";
import { routinePath } from "../../selection/members.js";
import { arrowPath, externalName } from "../../selection/names.js";
import { FunctionValue, TaskStart } from "../../tree/expression.js";

export function invocationEffect(forms: Forms, body: SelectedBody): TaskStart | boolean {
    const form = body.form;
    if (is<SequenceBody | AsyncSequence>(form)) {
        return false;
    }
    if (!is<Task>(form)) {
        const id = body.id;
        return is<Id<InstanceKey>>(id)
            ? forms.layout.families.groups.written(forms.layout.selection, id).signature.fails
            : body.signature.fails;
    }
    const output = forms.program.types.argument(body.signature.result.type, 0);
    return new TaskStart(forms.layout.releasePolicy(output), bodyExecutor(forms.layout.selection, body.number));
}

export function plain(forms: Forms, type: TypeId, target: InstanceId | ExternalId): FunctionValue {
    const program: borrow<Program> = forms.program;
    const count = program.types.parameterCount(type);
    let direct = forms.layout.arrow(program, type);
    const selection: borrow<Selection> = forms.layout.selection;
    const receives = valueExecutor(selection, type);
    if (is<Id<InstanceKey>>(target)) {
        const path = routinePath(forms.layout.routines.at(target));
        const body = selection.facts.bodies.instance(target);
        direct.independent = forms.layout.environments.independent(type, body);
        const arity = new Arity(count, receives, bodyExecutor(selection, body));
        return new FunctionValue(
            arrowPath(type),
            path,
            arity,
            invocationEffect(forms, selection.body(body, new Host())),
            direct,
        );
    }
    const external = program.external(target);
    const inputs = new Arity(count, receives, externalExecutor(program, selection, target));
    return new FunctionValue(
        arrowPath(type),
        concat("crate::", externalName(forms.layout.families.source.external(target) ?? target)),
        inputs,
        external.rules.effects.mayFail,
        direct,
    );
}
