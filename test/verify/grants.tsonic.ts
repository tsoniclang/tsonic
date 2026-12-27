import { Id } from "../../src/base/identity/id.js";
import type { OperationRow } from "../../src/core/operations/operation.js";
import type { InstanceKey } from "../../src/core/storage/key.js";
import type { Verified } from "../../src/core/bodies/verified.js";
import { type borrow, Error, type uint32 } from "../../src/platform/core.js";
import type { Program } from "../../src/program/rows/program.js";

// Count only connected links. Three independent supports do not form a chain.
export function depth(program: Program): uint32 {
    const code: borrow<Verified> = program.instance(new Id<InstanceKey>(0)).code;
    let best: uint32 = 0;
    for (let n: uint32 = 0; n < code.body.rows.operations.count(); n += 1) {
        const uses = code.uses(new Id<OperationRow>(n));
        for (let i: uint32 = 0; i < uses.count; i += 1) {
            const held = code.use(code.at(uses, i)).support;
            for (let j: uint32 = 0; j < held.count; j += 1) {
                let link = code.support(code.at(held, j));
                let count: uint32 = 1;
                while (link.needsParent) {
                    const parent = link.parent;
                    if (parent === null || count > code.supportCount()) throw new Error("Invalid required parent");
                    count += 1;
                    link = code.support(parent);
                }
                if (count > best) best = count;
            }
        }
    }
    return best;
}
