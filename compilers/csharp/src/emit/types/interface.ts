import { resultType, scalarInput, storedInput } from "../../layout/loan.js";
import { armType } from "../../layout/shape.js";
import { Host } from "@program/targets/control/bodies";
import { Id } from "@base/identity/id";
import type { DeliveryKey } from "@core/storage/key";
import type { DispatchRequest } from "../../layout/requirements.js";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { Alternatives } from "../../layout/view.js";
import { Dispatch, Receiver } from "../../tree/tree.js";
import { mode, parameter } from "../frame/bindings.js";

export function delivery(
    program: Program,
    layout: mut<Layout>,
    choices: Alternatives,
    request: DispatchRequest,
    slot: uint32,
): Dispatch | null {
    const type = request.type;
    const signature = choices.requirement(program, type, slot);
    let result = layout.select(program, signature.result);
    if (result === null) {
        return null;
    }
    result = resultType(result, signature.content.read(), signature.content.owned(), request.descriptor);
    let row = new Dispatch(type, result);
    row.slot = slot;
    for (let i: uint32 = 1; i < signature.inputs.count; i += 1) {
        const input = program.input(program.at(signature.inputs, i));
        const field = layout.select(program, input.type);
        if (field === null) {
            return null;
        }
        const bits = scalarInput(field, program.types.binding(signature.origins), true, i);
        row.inputs.push(parameter(field, input.content, 0, bits));
    }
    if (!choices.deliveries.containsKey(type)) {
        return move(row);
    }
    // The receiver keeps the original tag even when the request is for a wider view.
    for (const tag of choices.deliveries[type]) {
        const item = program.delivery(new Id<DeliveryKey>(tag));
        const id = program.at(item.functions, slot);
        const own = program.instance(id).signature;
        const first = program.input(program.at(own.inputs, 0));
        const concrete = layout.select(program, item.concrete);
        if (concrete === null) {
            return null;
        }
        row.receivers.push(new Receiver(tag, concrete, mode(first.content, concrete.interior)));
        const method = choices.selected.facts.bodies.instance(id);
        row.targets.push(method);
        const body = choices.selected.body(method, new Host());
        const receiver = body.signature.receiver;
        if (receiver !== null && storedInput(layout.shapes, body, receiver, armType(layout.shapes, item.concrete))) {
            row.receiversKept.insert(method);
        }
    }
    return move(row);
}
