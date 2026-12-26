import { rootScope } from "@core/storage/marks";
import { releaseIssue } from "./releases/release.js";
import { Plan } from "./slots/plan.js";
import type { Body } from "@core/bodies/body";
import { Id } from "@base/identity/id";
import type { InstanceKey } from "@core/storage/key";
import type { Slot } from "@core/storage/slot";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf, unsupported } from "@program/targets/refusal";
import type { Reach } from "@program/targets/reach";
import type { Layout } from "../layout/layout.js";
import { Routine } from "../tree/routine.js";
import { Tree } from "../tree/tree.js";
import { variable } from "./slots/variable.js";
import { Frame } from "./frame/frame.js";
import { scope } from "./body.js";

function instanceBody(program: Program, method: uint32, layout: mut<Layout>): Routine | Refusal {
    const instance = program.rows.instances.at(new Id<InstanceKey>(method));
    const at = siteOf(program, instance.origin);
    if (instance.form.waits || instance.form.yields) return unsupported("CSHARP", "suspending methods", at);
    let result = layout.select(program, instance.signature.result);
    if (result === null || (!instance.signature.content.owned() && result.keyword === "Fault")) {
        return unsupported("CSHARP", "method result", at);
    }
    result.address = !result.view && !instance.signature.content.owned();
    let routine = new Routine(method, result);
    const body: borrow<Body> = instance.code.body;
    for (let i: uint32 = 0; i < body.rows.slots.count(); i += 1) {
        const slot = body.rows.slots.at(new Id<Slot>(i));
        const type = layout.select(program, slot.type);
        if (type === null || type.keyword === "void") {
            const name = slot.name;
            return unsupported("CSHARP", "slot requiring a different representation", name === null ? at : siteOf(program, name.origin));
        }
        routine.slots.add(variable(slot, type));
    }
    for (let i: uint32 = 0; i < body.inputs.count; i += 1) {
        routine.inputs.add(body.rows.pool.at<Slot>(body.inputs, i).position);
    }
    const plan = new Plan(program, instance.code, layout);
    const missing = releaseIssue(plan);
    if (missing !== null) return unsupported("CSHARP", missing, at);
    let frame = new Frame(plan);
    const refused = scope(frame, rootScope(), body.root, routine);
    if (refused !== null) return refused;
    return move(routine);
}

export function emitModule(program: Program, reach: Reach, layout: mut<Layout>): Tree | Refusal {
    let tree = new Tree();
    for (let method: uint32 = 0; method < program.rows.instances.count(); method += 1) {
        if (reach.instances.at(method) === 0) continue;
        const row = instanceBody(program, method, layout);
        if (is<Refusal>(row)) return row;
        tree.methods.add(move(row));
    }
    return move(tree);
}
