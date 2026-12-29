import { checkedAliases, checkedFailure, checkedOperations, checkedShape } from "../dist/index.js";
import { generateSource } from "./generate.mjs";

// Compare the command's detached projection with access to the same compiler in memory.
export function generateHost(program, manifest, inputs) {
    const f = inputs.failure;
    return generateSource(
        {
            operations: checkedOperations(program),
            aliases: checkedAliases(program),
            shape: id => checkedShape(program, id),
            failurePlan: f ? checkedFailure(program, f.instance, f.module, f.factory) : null,
        },
        manifest,
        inputs,
    );
}
