import { Runtime } from "../tree/catalog.js";
import { replace } from "lang:storage";
import type { Facts } from "@program/targets/selection/facts";
import { rowAt, rowCount } from "@platform/list";
import { Id } from "@base/identity/id";
import type { DeliveryKey, InstanceKey } from "@core/storage/key";
import type { CSharpOptions } from "../selection/options.js";
import { Alternatives, dispatchKey } from "../layout/view.js";
import { callableFamilies } from "./types/callable.js";
import { memberForms } from "./types/member.js";
import { bodyScopes, closedApplication } from "./types/signature.js";
import { localType } from "./types/declared.js";
import type { Applied } from "../tree/applied.js";
import { Invoke } from "../tree/expression.js";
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
        if (i < facts.bodies.count && layout.shapes.table.routines.owner(i) !== null) {
            represented(program, layout, i);
        }
        if (layout.shapes.table.routines.first(i) !== i) {
            continue;
        }
        const row = writeBody(program, choices, layout, i, options);
        if (is<Refusal>(row)) {
            return row;
        }
        requested(layout, row);
        bodies.push(move(row));
    }
    enterTree(layout, tree, move(bodies));
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        if (facts.index.body(i)) {
            const applied = closedApplication(layout.shapes, new Id<InstanceKey>(i));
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

// The structs that the calls of a body name between `<` and `>`.
function requested(layout: mut<Layout>, row: Routine): void {
    for (const value of row.expressions) {
        const applied: borrow<Applied | null> = is<Invoke>(value) ? value.applied : null;
        if (applied !== null) {
            for (const policy of applied.policies) {
                layout.policies.insert(policy);
            }
        }
    }
}

// The written body stands for this one. Its closed types still need their structs and policies.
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
        layout.detached.insert(
            layout.shapes.table.routines.first(facts.bodies.instance(rowAt(facts.entries, i).instance)),
        );
    }
    memberForms(layout);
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

// A caller supplies one location when at least one selected arm retains it.
function arm(layout: mut<Layout>, key: string, method: uint32): void {
    const number = layout.shapes.table.routines.first(method);
    layout.detached.insert(number);
    const body = layout.shapes.body(number);
    let scopes = bodyScopes(layout.shapes, body);
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        const id = rowAt(body.signature.parameters, i);
        const input = body.binding(id);
        if (input.mode.owned() || !storedInput(layout.shapes, body, id, localType(layout.shapes, scopes, input.type))) {
            continue;
        }
        if (!layout.locations.containsKey(key)) {
            layout.locations.set(key, new Set<uint32>());
        }
        layout.locations[key].insert(i);
    }
}
