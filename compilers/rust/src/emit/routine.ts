import { type InputLoan, inputLoan, separateContent } from "../layout/origins.js";
import { type Effects, Routine, type RoutineName } from "../tree/routine.js";
import type { Source } from "./frame/source.js";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import {
    AsyncSequence,
    type Domain,
    Executor,
    type SelectedBody,
    SequenceBody,
    type Signature,
    Task,
} from "@program/targets/control/bodies";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import type { BindingRef } from "@core/bodies/structure";
import { rowAt, rowCount } from "@platform/list";
import { callerParameter } from "../layout/driver.js";
import { environmentName } from "../layout/environment.js";
import { concat } from "../platform/format.js";
import { closureName } from "../selection/names.js";
import { internal } from "../selection/diagnostic.js";
import { Parameter, Type } from "../tree/type.js";
import { writeBody } from "./body.js";
import { Forms, contentType } from "./types/typing.js";
import type { Link } from "./frame/link.js";
import type { Frame } from "./frame/frame.js";
import { Refusal } from "@program/targets/refusal";
import type { Block } from "../tree/block.js";
import { callerLoan } from "./frame/source.js";

export function routine(link: mut<Link>, number: uint32, domain: Domain): Refusal | null {
    const item = writeBody(link, number, domain);
    if (is<Refusal>(item)) {
        return item;
    }
    link.tree.items.add(item);
    return null;
}

export function needsFrame(body: SelectedBody): boolean {
    return is<SequenceBody | AsyncSequence>(body.form) || (is<Task>(body.form) && body.canSuspend);
}

export function sealRoutine(frame: mut<Frame>, page: Source, block: Block, effects: Effects): Routine | Refusal {
    const body: borrow<SelectedBody> = page.body;
    const id = body.id;
    const signature: borrow<Signature> = body.signature;
    const result = signature.result;
    const forms = new Forms(page.program, page.layout);
    const outputType = is<Task>(body.form) ? page.program.types.argument(result.type, 0) : result.type;
    const origins = page.program.types.binding(result.origins);
    const bound =
        (result.mode.owned() && page.layout.lifetime(outputType)) ||
        (origins.count() !== 0 &&
            (page.layout.pointer(outputType, result.mode) ||
                page.layout.lifetime(outputType) ||
                (result.mode.read() && page.layout.viewAddress(outputType))));
    let output = contentType(frame.tree, forms, outputType, result.mode, bound);
    if (output === null) {
        return internal("selected result representation", body.definition.site);
    }
    output.separate = separateContent(page.layout, outputType, origins);
    let inputs = new IdList<Parameter>();
    if (is<Id<ClosureKey>>(id) && rowCount(signature.captures) > 0) {
        const environment = new Type(concat("crate::tsonic_types::", environmentName(id)), null, null, null);
        const closure = page.program.closure(id);
        const exclusive = page.layout.environments.mutates(id);
        const mode = page.program.callableOnce(closure.type)
            ? environment
            : new Type(exclusive ? "&mut" : "&", frame.tree.types.add(environment), null, null);
        const owner = frame.environment;
        if (owner === null) {
            return internal("closure receiver", body.definition.site);
        }
        inputs.append(frame.tree.parameters.add(new Parameter(owner, mode)));
    }
    const receiver = signature.receiver;
    const associated = is<Id<InstanceKey>>(id) ? page.layout.routines.at(id).owner : null;
    if (receiver !== null) {
        if (associated !== null && !effects.yields) {
            markSelf(frame, page, receiver, associated);
        }
        parameter(frame, page, inputs, receiver, bound ? inputLoan(page.layout, outputType, origins, true, 0) : null);
    }
    for (let i: uint32 = 0; i < rowCount(signature.parameters); i += 1) {
        const index = receiver === null ? i : i + 1;
        parameter(
            frame,
            page,
            inputs,
            rowAt(signature.parameters, i),
            bound ? inputLoan(page.layout, outputType, origins, receiver !== null, index) : null,
        );
    }
    const held = effects.waits && !effects.yields;
    let hasExecutor = false;
    for (let i: uint32 = 0; i < rowCount(signature.implicit); i += 1) {
        const input = rowAt(signature.implicit, i);
        if (is<Executor>(input.purpose)) {
            hasExecutor = true;
            const key = callerParameter(frame.tree, page.layout, inputs, held);
            if (key === null) {
                return internal("selected executor parameter", body.definition.site);
            }
        }
    }
    const name: RoutineName | string = is<Id<InstanceKey>>(id) ? page.layout.routines.at(id) : closureName(id);
    let item = new Routine(name, frame.tree.parameters.run(inputs), output, block, effects);
    item.prefix = frame.prefix;
    item.prefixExits = frame.prefixExits;
    const form = page.body.form;
    item.ready = is<Task>(form) && !page.body.canSuspend && callerLoan(page.program, page.layout, page.body);
    if (is<Id<InstanceKey>>(id) && associated !== null) {
        frame.tree.usage.name(concat("crate::", associated));
        const owner = page.program.instance(id).application.owner;
        item.ownerBorrowed = owner !== null && page.layout.lifetime(owner);
    }
    item.hasExecutor = hasExecutor;
    return item;
}

// Rust writes the first input of a method as `self` when it is the class itself or a reference to it.
function markSelf(frame: mut<Frame>, page: Source, id: BindingRef, owner: string): void {
    const type = frame.type(page, id);
    const inner = type.inner;
    const loan = type.name === "&" || type.name === "&mut";
    const target = inner === null ? type : loan ? frame.tree.types.at(inner) : null;
    if (target !== null && target.name === concat("crate::", owner)) {
        const name = frame.name(id);
        frame.tree.markReceiver(name);
    }
}

function parameter(
    frame: mut<Frame>,
    page: Source,
    inputs: mut<IdList<Parameter>>,
    id: BindingRef,
    loan: InputLoan | null,
): void {
    const name = frame.name(id);
    let type = frame.type(page, id);
    if (loan !== null) {
        type.bound = loan.bound;
        type.address = loan.address;
        type.content = loan.content;
        type.separate = loan.separate;
    }
    inputs.append(frame.tree.parameters.add(new Parameter(name, type)));
}
