import { checkedAliases, checkedRoles, checkedOperations, checkedShape } from "../dist/index.js";
import { generateSource } from "./generate.mjs";

// Compare the command's detached projection with access to the same compiler in memory.
export function generateHost(program, manifest, inputs) {
    return generateSource(
        {
            operations: checkedOperations(program),
            aliases: checkedAliases(program),
            shape: id => checkedShape(program, id),
            roles: checkedRoles(program),
        },
        manifest,
        inputs,
    );
}
