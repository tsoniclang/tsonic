import { Runtime } from "../tree/catalog.js";
import { replace } from "lang:storage";
import type { Facts } from "@program/targets/selection/facts";
import { rowAt, rowCount } from "@platform/list";
import { Id } from "@base/identity/id";
import type { DeliveryKey, InstanceKey } from "@core/storage/key";
import type { TypeRow } from "@types/rows/type-rows";
import type { CSharpOptions } from "../selection/options.js";
import { Alternatives, dispatchKey } from "../layout/view.js";
import { armType } from "../layout/typing.js";
import { Scopes } from "../layout/scopes.js";
import type { Policies } from "../layout/generic/policies.js";
import type { Routines } from "../layout/generic/routines.js";
import { callableFamilies } from "./types/callable.js";
import { application } from "./types/signature.js";
import { storedInput } from "../layout/loan.js";
import { Host } from "@program/targets/control/bodies";
import { writeBody } from "./body.js";
import { enterTree } from "./signatures.js";
import type { Routine } from "../tree/routine.js";
import { constants, lentConstants } from "./values/constant.js";
import { dispatch } from "./types/dispatch.js";
import { stepped } from "./cleanup/stepped.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Selection } from "@program/targets/publication/select";
import type { Layout } from "../layout/layout.js";
import { Callables } from "../tree/callable.js";
import { Tree } from "../tree/tree.js";

export function reserveModule(
    program: Program,
    choices: Alternatives,
    layout: mut<Layout>,
    options: CSharpOptions,
    main: uint32 | null,
): Tree | Refusal {
    entries(program, choices, layout, main);
    const selected: borrow<Selection> = choices.selected;
    let tree = new Tree();
    let bodies: Routine[] = [];
    const facts: borrow<Facts> = selected.facts;
    const count = facts.bodies.count + facts.kernels.additionalHosts();
    for (let i: uint32 = 0; i < count; i += 1) {
        if (i < facts.bodies.count && !facts.index.body(i)) {
            continue;
        }
        if (layout.shapes.table.routines.first(i) !== i) {
            represented(program, layout, i);
            continue;
        }
        const row = writeBody(program, choices, layout, i, options);
        if (is<Refusal>(row)) {
            return row;
        }
        bodies.push(move(row));
    }
    enterTree(layout, tree, move(bodies));
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        if (facts.index.body(i)) {
            const applied = application(layout.shapes, new Scopes(), new Id<InstanceKey>(i), null);
            for (const policy of applied.policies) {
                layout.policies.insert(policy);
            }
            tree.applied.set(i, move(applied));
        }
    }
    const badData = constants(program, selected, layout, tree);
    if (badData !== null) {
        return badData;
    }
    return move(tree);
}

// The shared body stands for this one. Its closed types still need their structs and policies.
function represented(program: Program, layout: mut<Layout>, number: uint32): void {
    const body = layout.shapes.selected.body(number, new Host());
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        layout.select(program, rowAt(body.bindings, i).type);
    }
    for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
        const row = body.expression(body.expressionRef(i));
        if (row.reachable) {
            layout.select(program, row.type);
        }
    }
}

export function emitModule(
    program: Program,
    choices: Alternatives,
    layout: mut<Layout>,
    tree: mut<Tree>,
): Refusal | null {
    const data = lentConstants(program, layout, tree);
    if (data !== null) {
        return data;
    }
    tree.environments = replace(layout.environments, new Map<uint32, Routine>());
    tree.callables = replace(layout.callables, new Callables());
    tree.callables.executor = layout.executor;
    const missing = dispatch(program, layout, choices, tree);
    if (missing !== null) {
        return missing;
    }
    let used = replace(layout.requests.runtime, new Runtime());
    stepped(program, layout, tree, used);
    layout.requests.runtime = move(used);
    return null;
}

function entries(program: Program, choices: Alternatives, layout: mut<Layout>, main: uint32 | null): void {
    const facts: borrow<Facts> = choices.selected.facts;
    if (main !== null) {
        layout.detached.insert(main);
    }
    for (let i: uint32 = 0; i < rowCount(facts.entries); i += 1) {
        layout.detached.insert(facts.bodies.instance(rowAt(facts.entries, i).instance));
    }
    keptReceivers(program, layout);
    callableFamilies(program, choices, layout);
    for (const family of choices.deliveries) {
        for (const index of family.value) {
            const item = program.delivery(new Id<DeliveryKey>(index));
            for (let i: uint32 = 0; i < item.functions.count; i += 1) {
                arm(layout, dispatchKey(family.key, i), facts.bodies.instance(program.at(item.functions, i)));
            }
        }
    }
}

// The same for the functions behind a policy: RItems.Leave(rule, …) gives the loan that one of the answers keeps.
function keptReceivers(program: Program, layout: mut<Layout>): void {
    const policies: borrow<Policies> = layout.shapes.table.generics.policies;
    const routines: borrow<Routines> = layout.shapes.table.routines;
    let found: uint32[] = [];
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        for (const member of policies.extra(i)) {
            const sample = member === 0 ? null : routines.sample(member);
            const method = sample === null ? null : routines.answer(new Id<TypeRow>(i), member);
            if (method !== null && keepsReceiver(layout, method)) {
                found.push(member);
            }
        }
    }
    for (const member of policies.members) {
        if (member === 0 || routines.sample(member) === null) {
            continue;
        }
        const place = routines.answering(member);
        for (const row of routines.policies().answers) {
            if (row.member === place && keepsReceiver(layout, row.method.position)) {
                found.push(member);
            }
        }
    }
    for (const member of found) {
        layout.keptReceivers.insert(member);
    }
}

function keepsReceiver(layout: Layout, method: uint32): boolean {
    const body = layout.shapes.body(layout.shapes.table.routines.first(method));
    const id = body.signature.receiver;
    return id !== null && storedInput(layout.shapes, body, id, armType(layout.shapes, body.binding(id).type));
}

// A caller supplies one location when at least one selected arm retains it.
function arm(layout: mut<Layout>, key: string, method: uint32): void {
    layout.detached.insert(method);
    const body = layout.shapes.body(method);
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        const id = rowAt(body.signature.parameters, i);
        const input = body.binding(id);
        if (input.mode.owned() || !storedInput(layout.shapes, body, id, armType(layout.shapes, input.type))) {
            continue;
        }
        if (!layout.locations.containsKey(key)) {
            layout.locations.set(key, new Set<uint32>());
        }
        layout.locations[key].insert(i);
    }
}
