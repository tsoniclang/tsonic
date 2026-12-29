import { Id } from "@base/identity/id";
import { Call, externalOfTarget } from "@core/operations/call";
import type { Verified } from "@core/bodies/verified";
import type { InstanceKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import { buildAt } from "@program/rows/function-source";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import type { Selection } from "@program/targets/selection/selection";
import { Suppliers } from "@program/targets/suppliers";
import { boundReceiver } from "@source/external";
import type { Alternatives } from "../../layout/view.js";
import type { Tree } from "../../tree/tree.js";

function bounded(tree: Tree): boolean {
    for (const adapter of tree.adapters) {
        for (const slot of adapter.inputs) {
            if (slot.conversion === "Receiver") {
                return true;
            }
        }
    }
    return false;
}

// A forwarded closure's build belongs to its supplier, not necessarily
// the body passing the binding across the thread boundary.
export function workerTargets(
    program: Program,
    selected: Selection,
    tree: Tree,
    choices: mut<Alternatives>,
): Refusal | null {
    if (!bounded(tree)) {
        return null;
    }
    let suppliers = new Suppliers(program, selected);
    for (const method of tree.methods) {
        const code: borrow<Verified> = selected.bodies.code(program, method.method);
        for (let point = code.nextReached(0); point !== null; point = code.nextReached(point.position + 1)) {
            const row = code.body.row(point);
            const call = row.operation;
            if (!is<Call>(call)) {
                continue;
            }
            const target = externalOfTarget(selected.index.target(method.method, point, call));
            if (target === null) {
                continue;
            }
            const external = program.external(target);
            if (!external.signature.receiver || external.rules.parameterCount() !== 1) {
                continue;
            }
            const bound = external.rules.parameter(0).bound;
            if (bound === null || !bound.same(boundReceiver)) {
                continue;
            }
            const job = code.body.taken(code.body.at(call.inputs, 1));
            const origins = suppliers.resolve(program, selected, method.method, job);
            if (origins === null || rowCount(origins) === 0) {
                return new Refusal(
                    "CSHARP_LINK",
                    "The bounded job has no complete set of checked suppliers.",
                    siteOf(program, row.origin),
                );
            }
            const type = program.input(program.at(external.signature.inputs, 1)).type;
            for (let i: uint32 = 0; i < rowCount(origins); i += 1) {
                const supplier = rowAt(origins, i);
                const source = supplier.source;
                if (is<Id<InstanceKey>>(source)) {
                    choices.add(type.position, selected.bodies.instance(source));
                } else {
                    const owner: borrow<Verified> = selected.bodies.code(program, supplier.body);
                    const build = buildAt(owner.body.rows, source);
                    choices.add(type.position, selected.bodies.closure(build.body));
                }
            }
        }
    }
    choices.jobs = move(suppliers);
    return null;
}
