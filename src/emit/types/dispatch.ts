import { Id } from "@base/identity/id";
import { CallableConstant, type Constant } from "@core/storage/constant";
import { BodyList } from "@program/rows/body-list";
import { ClosureBuild } from "@core/operations/build";
import type { Verified } from "@core/bodies/verified";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { Reach } from "@program/targets/reach";
import { siteOf, unsupported, type Refusal } from "@program/targets/refusal";
import type { TypeRow } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { type Expression, Invoke } from "../../tree/expression.js";
import { Variable } from "../../tree/routine.js";
import { Assign } from "../../tree/statement.js";
import { Dispatch, type Tree } from "../../tree/tree.js";
import { mode } from "../slots/variable.js";

function alternatives(program: Program, reach: Reach): Map<uint32, Set<uint32>> {
    let targets = new Map<uint32, Set<uint32>>();
    for (let i: uint32 = 0; i < program.rows.constants.count(); i += 1) {
        const item = program.rows.constants.at(new Id<Constant>(i));
        if (!is<CallableConstant>(item)) continue;
        const target = item.target;
        if (!is<Id<InstanceKey>>(target) || reach.instances.at(target.position) === 0) continue;
        if (!targets.has(item.type.position)) targets.set(item.type.position, new Set<uint32>());
        targets[item.type.position].add(target.position);
    }
    const bodies = new BodyList(program);
    for (let i: uint32 = 0; i < reach.bodies.count(); i += 1) {
        const code: borrow<Verified> = bodies.code(program, reach.bodies.at(i));
        for (let point = code.nextReached(0); point !== null; point = code.nextReached(point.position + 1)) {
            const row = code.body.rows.operations.at(point).operation;
            if (!is<ClosureBuild>(row)) continue;
            const type = code.body.rows.slots.at(row.result).type.position;
            if (!targets.has(type)) targets.set(type, new Set<uint32>());
            targets[type].add(bodies.closure(row.body));
        }
    }
    return move(targets);
}

function signature(program: Program, layout: mut<Layout>, index: uint32): Dispatch | null {
    const type = new Id<TypeRow>(index);
    let output = layout.select(program, program.types.resultType(type));
    if (output === null) return null;
    output.address = !output.view && !program.types.resultBinding(type).access.value();
    let row = new Dispatch(index, output);
    for (let i: uint32 = 0; i < program.types.parameterCount(type); i += 1) {
        const input = program.types.input(type, i);
        const field = layout.select(program, input.type);
        if (field === null) return null;
        row.inputs.add(new Variable(field, field.view ? "" : mode(input.access), 0));
    }
    return move(row);
}

export function dispatch(program: Program, layout: mut<Layout>, reach: Reach, tree: mut<Tree>): Refusal | null {
    const choices = alternatives(program, reach);
    let done = new Set<uint32>();
    for (const method of tree.methods) {
        for (const item of method.statements) {
            if (!is<Assign>(item)) continue;
            const value: borrow<Expression> = item.value;
            if (!is<Invoke>(value) || value.direct || done.has(value.method)) continue;
            let row = signature(program, layout, value.method);
            if (row === null || !choices.has(value.method)) {
                const count = program.rows.instances.count();
                const at = method.method < count ? program.rows.instances.at(new Id<InstanceKey>(method.method)).origin :
                    program.rows.closures.at(new Id<ClosureKey>(method.method - count)).origin;
                return unsupported("CSHARP", "function value alternatives", siteOf(program, at));
            }
            const bodies = new BodyList(program);
            for (const target of choices[value.method]) {
                if (bodies.code(program, target).body.captures.count !== 0) row.environments.add(target);
                row.targets.add(target);
            }
            done.add(value.method);
            tree.dispatches.add(move(row));
        }
    }
    return null;
}
