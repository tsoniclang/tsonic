import { Runtime } from "../tree/catalog.js";
import { replace } from "lang:storage";
import type { Facts } from "@program/targets/selection/facts";
import { rowAt, rowCount } from "@platform/list";
import { Host } from "@program/targets/control/bodies";
import { Alternatives } from "../layout/view.js";
import type { Routine } from "../tree/routine.js";
import { writeBody } from "./body.js";
import { constants, lentConstants } from "./values/constant.js";
import { dispatch } from "./types/dispatch.js";
import { stepped } from "./cleanup/stepped.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Selection } from "@program/targets/control/select";
import type { Layout } from "../layout/layout.js";
import { Tree } from "../tree/tree.js";

export function reserveModule(program: Program, selected: Selection, layout: mut<Layout>): Tree | Refusal {
    let tree = new Tree();
    const facts: borrow<Facts> = selected.facts;
    const count = facts.bodies.count + facts.kernels.additionalHosts();
    for (let i: uint32 = 0; i < count; i += 1) {
        if (i < facts.bodies.count && !facts.index.body(i)) {
            continue;
        }
        const row = writeBody(program, selected, layout, i, new Host());
        if (is<Refusal>(row)) {
            return row;
        }
        tree.methods.push(move(row));
    }
    const badData = constants(program, selected, layout, tree);
    if (badData !== null) {
        return badData;
    }
    return move(tree);
}

export function emitModule(
    program: Program,
    selected: Selection,
    layout: mut<Layout>,
    tree: mut<Tree>,
): Refusal | null {
    let choices = new Alternatives(program, selected);
    const data = lentConstants(program, layout, tree);
    if (data !== null) {
        return data;
    }
    const missing = dispatch(program, layout, choices, tree);
    if (missing !== null) {
        return missing;
    }
    let used = replace(layout.requests.runtime, new Runtime());
    stepped(program, layout, tree, choices.consuming, used);
    layout.requests.runtime = move(used);
    return null;
}

export function selectMembers(selected: Selection, tree: mut<Tree>, main: uint32 | null): void {
    const separate = entries(selected, tree);
    let members = new Set<string>();
    for (let i: uint32 = 0; i < tree.methods.len(); i += 1) {
        const row: borrow<Routine> = tree.methods[i];
        const receiver = row.receiver;
        if (receiver === null) {
            continue;
        }
        const type = row.variables[receiver].type;
        const key = memberKey(row, receiver);
        const explicit = separate.contains(row.method) || (main !== null && row.method === main) ||
            type.scalar || type.storage() || type.view || type.union || !members.insert(key);
        tree.methods[i].explicitReceiver = explicit;
    }
}
function entries(selected: Selection, tree: Tree): Set<uint32> {
    let separate = new Set<uint32>();
    for (let i: uint32 = 0; i < rowCount(selected.facts.entries); i += 1) {
        separate.insert(selected.facts.bodies.instance(rowAt(selected.facts.entries, i).instance));
    }
    for (const table of tree.dispatches) {
        for (const id of table.targets) {
            separate.insert(id);
        }
    }
    return move(separate);
}

// CLR signatures do not include the return type, readonly receiver or
// erased type arguments. A ref and an in input also occupy the same slot.
function memberKey(row: Routine, receiver: uint32): string {
    let inputs: string[] = [];
    if (!row.executor.isEmpty()) {
        inputs.push(row.executor);
    }
    for (const slot of row.inputs) {
        if (slot === receiver) {
            continue;
        }
        const variable = row.variables[slot];
        const name = variable.type.keyword;
        inputs.push(variable.mode.isEmpty() ? name : `&${name}`);
    }
    const member = row.constructs ? ".ctor" : row.authored;
    return `${row.variables[receiver].type.keyword}.${member}(${inputs.join(",")})`;
}
