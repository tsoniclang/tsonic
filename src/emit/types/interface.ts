import { resultType } from "../../layout/loan.js";
import { Id } from "@base/identity/id";
import type { DeliveryKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { Alternatives } from "../../layout/view.js";
import { Dispatch, Receiver } from "../../tree/tree.js";
import { mode, parameter } from "../slots/variable.js";

export function delivery(program: Program, layout: mut<Layout>, choices: Alternatives, type: uint32, slot: uint32): Dispatch | null {
    const signature = choices.requirement(program, type, slot);
    if (signature === null) return null;
    let result = layout.select(program, signature.result);
    if (result === null) return null;
    result = resultType(result, signature.content.read(), signature.content.owned());
    let row = new Dispatch(type, result);
    row.slot = slot;
    for (let i: uint32 = 1; i < signature.inputs.count; i += 1) {
        const input = program.rows.inputs.at(program.rows.pool.at(signature.inputs, i));
        const field = layout.select(program, input.type);
        if (field === null) return null;
        row.inputs.add(parameter(field, input.content, 0));
    }
    for (const index of choices.deliveries[type]) {
        const item = program.rows.deliveries.at(new Id<DeliveryKey>(index));
        const id = program.rows.pool.at(item.functions, slot);
        const own = program.rows.instances.at(id).signature;
        const first = program.rows.inputs.at(program.rows.pool.at(own.inputs, 0));
        const concrete = layout.select(program, item.concrete);
        if (concrete === null || (concrete.view && first.content.owned())) return null;
        row.receivers.add(new Receiver(index, concrete, mode(first.content)));
        row.targets.add(id.position);
    }
    return move(row);
}
