import type { Program } from "@program/rows/program";
import type { External } from "@program/rows/boundary";
import type { Layout } from "../layout/layout.js";
import { Adapter, Transport } from "../tree/binding.js";
import { passage } from "./arguments.js";

// The checker already excludes retained ranges, callbacks, fallible links and
// unsupported numbers. Carry the declared count slot to the interop stub.
export function foreignAdapter(
    program: Program,
    layout: mut<Layout>,
    row: External,
    id: uint32,
    images: Map<uint32, string>,
): Adapter | null {
    const link = row.rules.effects.foreign;
    if (link === null || !images.containsKey(id)) {
        return null;
    }
    const signature = row.signature;
    const output = layout.select(program, signature.result);
    if (output === null || output.wideInteger() || (!output.scalar && output.keyword !== "void")) {
        return null;
    }
    const result = new Transport(output, output, 0, output.keyword);
    let adapter = new Adapter(id, link.symbol, result, false, false);
    adapter.access = "foreign";
    adapter.image = images[id];
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = program.input(program.at(signature.inputs, i));
        let slot = passage(program, layout, input.type, input.content);
        if (slot === null) {
            return null;
        }
        const count = row.rules.parameter(i).byteCount;
        if (count === null) {
            if (!slot.type.scalar || slot.type.wideInteger()) {
                return null;
            }
        } else {
            if (!slot.type.view || slot.scalar.keyword !== "byte") {
                return null;
            }
            slot.extent = count;
        }
        adapter.inputs.push(slot);
    }
    return move(adapter);
}
