import { replace } from "lang:storage";
import type { Facts } from "@program/targets/selection/facts";
import { rowAt, rowCount } from "@platform/list";
import { Id } from "@base/identity/id";
import type { DeliveryKey, InstanceKey } from "@core/storage/key";
import type { CSharpOptions } from "../selection/options.js";
import { Alternatives, dispatchKey } from "../layout/view.js";
import { arrowTypes, callableFamilies } from "./types/callable.js";
import { memberForms } from "./types/member.js";
import { bodyScopes, closedApplication } from "./types/signature.js";
import { localType } from "./types/declared.js";
import { typed } from "../layout/application.js";
import { storedInput } from "../layout/loan.js";
import { Host } from "@program/targets/control/bodies";
import { writeBody } from "./body.js";
import { enterTree } from "./signatures.js";
import type { Routine } from "../tree/routine.js";
import { constants, lentConstants } from "./values/constant.js";
import { dispatch } from "./types/dispatch.js";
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
        bodies.push(move(row));
    }
    enterTree(layout, tree, move(bodies));
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        if (facts.index.body(i)) {
            tree.applied.set(i, closedApplication(layout.shapes, new Id<InstanceKey>(i)));
        }
    }
    const badData = constants(program, selected, layout, tree);
    if (badData !== null) {
        return badData;
    }
    return move(tree);
}

// The written body stands for this one. Its closed types still need their structs.
function represented(program: Program, layout: mut<Layout>, number: uint32): void {
    const body = layout.shapes.selected.body(number, new Host());
    // A call writes the types of its application, also one of which no value is made.
    if (number < program.instances()) {
        const actuals = program.instance(new Id<InstanceKey>(number)).application.actuals;
        for (let i: uint32 = 0; i < actuals.count; i += 1) {
            const actual = program.at(actuals, i);
            if (typed(program, actual)) {
                layout.select(program, actual);
            }
        }
    }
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
    return dispatch(program, layout, choices, tree);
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
    arrowTypes(layout);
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
