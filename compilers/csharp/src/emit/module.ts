import { Runtime } from "../tree/catalog.js";
import { replace } from "lang:storage";
import type { Facts } from "@program/targets/selection/facts";
import { rowAt, rowCount } from "@platform/list";
import { Id } from "@base/identity/id";
import type { DeliveryKey } from "@core/storage/key";
import type { CSharpOptions } from "../selection/options.js";
import { Alternatives, dispatchKey } from "../layout/view.js";
import { armType } from "../layout/shape.js";
import { storedInput } from "../layout/loan.js";
import { Host } from "@program/targets/control/bodies";
import { writeBody } from "./body.js";
import { constants, lentConstants } from "./values/constant.js";
import { dispatch } from "./types/dispatch.js";
import { stepped } from "./cleanup/stepped.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Selection } from "@program/targets/publication/select";
import type { Layout } from "../layout/layout.js";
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
    const facts: borrow<Facts> = selected.facts;
    const count = facts.bodies.count + facts.kernels.additionalHosts();
    for (let i: uint32 = 0; i < count; i += 1) {
        if (i < facts.bodies.count && !facts.index.body(i)) {
            continue;
        }
        const row = writeBody(program, choices, layout, i, options);
        if (is<Refusal>(row)) {
            return row;
        }
        tree.methods.push(move(row));
    }
    tree.environments = replace(layout.environments, []);
    const badData = constants(program, selected, layout, tree);
    if (badData !== null) {
        return badData;
    }
    return move(tree);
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
    for (const family of choices.functions) {
        for (const supplier of family.value) {
            arm(layout, dispatchKey(family.key, null), supplier);
        }
    }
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
    layout.detached.insert(method);
    const body = layout.shapes.selected.body(method, new Host());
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
