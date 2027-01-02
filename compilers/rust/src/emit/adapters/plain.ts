import type { Tree } from "../../tree/tree.js";
import { type SelectedBody, Host, Task, AsyncSequence, SequenceBody } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/publication/select";
import { bodyExecutor, externalExecutor, valueExecutor } from "../../layout/driver.js";
import { Arity } from "../../tree/type.js";
import { Id } from "@base/identity/id";
import type { ExternalId, InstanceId, InstanceKey } from "@core/storage/key";
import type { TypeId } from "@types/rows/type-rows";
import type { Forms } from "../types/typing.js";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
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
            ? forms.layout.families.written.at(id).body.signature.fails
            : body.signature.fails;
    }
    const output = forms.program.types.argument(body.signature.result.type, 0);
    return new TaskStart(forms.layout.releasePolicy(output), bodyExecutor(forms.layout.selection, body.number));
}

export function plain(tree: mut<Tree>, forms: Forms, type: TypeId, target: InstanceId | ExternalId): FunctionValue {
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
            pointerArity(tree, forms, type, arity),
            invocationEffect(forms, selection.body(body, new Host())),
            direct,
        );
    }
    const external = program.external(target);
    const inputs = new Arity(count, receives, externalExecutor(program, selection, target));
    return new FunctionValue(
        arrowPath(type),
        concat("crate::", externalName(forms.layout.families.groups().external(target) ?? target)),
        pointerArity(tree, forms, type, inputs),
        external.rules.effects.mayFail,
        direct,
    );
}

export function pointerArity(tree: mut<Tree>, forms: Forms, type: TypeId, arity: Arity): Arity {
    let result = arity;
    const count = forms.program.types.parameterCount(type);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (forms.layout.families.callbackScalar(type, i)) {
            result.copies = tree.inputCopies.count();
            for (let j: uint32 = 0; j < count; j += 1) {
                tree.inputCopies.append(forms.layout.families.callbackScalar(type, j) ? 1 : 0);
            }
            if (arity.forwarded > count) {
                tree.inputCopies.append(0);
            }
            break;
        }
    }
    return result;
}
