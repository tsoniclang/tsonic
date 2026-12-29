import { Binding } from "../tree/binding.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type InstanceKey, type ClosureKey } from "@core/storage/key";
import { type BindingRef } from "@core/bodies/structure";
import { is } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { SequenceBody, AsyncSequence, Task, Executor } from "@program/targets/control/bodies";
import { callerParameter } from "../layout/driver.js";
import { environmentName } from "../layout/environment.js";
import { concat } from "../platform/format.js";
import { closureName } from "../selection/names.js";
import { internal } from "../selection/diagnostic.js";
import { Type, Parameter } from "../tree/type.js";
import { writeBody } from "./body.js";
import { contentType, Forms } from "./types/typing.js";

import type { mut, uint32 } from "@platform/core";
import type { Domain, SelectedBody } from "@program/targets/control/bodies";
import type { Link } from "./frame/link.js";
import type { Frame } from "./frame/frame.js";
import type { Frame } from "./frame/frame.js";
import { Refusal } from "@program/targets/refusal";
import { Routine, type Effects } from "../tree/routine.js";
import type { Block } from "../tree/block.js";

export function routine(link: mut<Link>, number: uint32, domain: Domain): Refusal | null {
    const item = writeBody(link, link.layout.selection, number, domain);
    if (is<Refusal>(item)) return item;
    link.tree.items.add(item);
    return null;
}

export function needsFrame(body: SelectedBody): boolean {
    return is<SequenceBody | AsyncSequence>(body.form) || (is<Task>(body.form) && body.canSuspend);
}

export function sealRoutine(frame: mut<Frame>, block: Block, effects: Effects): Routine | Refusal {
    const body = frame.body;
    const id = body.id;
    const signature = body.signature;
    const result = signature.result;
    const forms = new Forms(frame.link.program, frame.link.layout);
    const output = contentType(frame.link.tree, forms, result.type, result.mode, false);
    if (output === null) return internal("selected result representation", body.definition.site);
    let inputs = new IdList<Parameter>();
    if (is<Id<ClosureKey>>(id) && rowCount(signature.captures) > 0) {
        const environment = new Type(concat("crate::tsonic_types::", environmentName(id)), null, null, null);
        const closure = frame.link.program.closure(id);
        const mode = frame.link.program.callableOnce(closure.type)
            ? environment
            : new Type("&mut", frame.link.tree.types.add(environment), null, null);
        const owner = frame.environment;
        if (owner === null) return internal("closure receiver", body.definition.site);
        inputs.append(frame.link.tree.parameters.add(new Parameter(owner, mode)));
    }
    const receiver = signature.receiver;
    if (receiver !== null) parameter(frame, inputs, receiver);
    for (let i: uint32 = 0; i < rowCount(signature.parameters); i += 1)
        parameter(frame, inputs, rowAt(signature.parameters, i));
    const held = effects.waits && !effects.yields;
    for (let i: uint32 = 0; i < rowCount(signature.implicit); i += 1) {
        const input = rowAt(signature.implicit, i);
        if (is<Executor>(input.purpose)) {
            const key = callerParameter(frame.link.tree, frame.link.layout, inputs, held);
            if (key === null) return internal("selected executor parameter", body.definition.site);
        }
    }
    const name = is<Id<InstanceKey>>(id) ? frame.link.layout.routines.at(id) : closureName(id);
    let item = new Routine(name, frame.link.tree.parameters.run(inputs), output, block, effects);
    item.holdsExecutor = held && rowCount(signature.implicit) !== 0;
    return item;
}

function parameter(frame: mut<Frame>, inputs: mut<IdList<Parameter>>, id: BindingRef): void {
    const name = frame.name(id);
    const type = frame.type(id);
    inputs.append(frame.link.tree.parameters.add(new Parameter(name, type)));
}
