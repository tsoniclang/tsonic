import { StaticValue, Struct } from "../tree/item.js";
import { rowAt, rowCount } from "@platform/list";
import { Link } from "./frame/link.js";
import { Host } from "@program/targets/control/bodies";
import { is, move, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Refusal } from "@program/targets/refusal";
import type { Layout } from "../layout/layout.js";
import type { OutputModule } from "../selection/modules.js";
import type { Usage } from "../tree/usage.js";
import { arrowPath } from "../selection/names.js";
import { Tree } from "../tree/tree.js";
import { routine } from "./body.js";

export function emitModule(program: Program, file: OutputModule, layout: Layout, usage: Usage): Tree | Refusal {
    let tree = new Tree();
    for (let i: uint32 = 0; i < rowCount(file.declarations); i += 1) {
        const row = rowAt(file.declarations, i);
        if (is<StaticValue>(row)) {
            tree.reserveStatic(row.name);
        }
        if (is<Struct>(row) && row.fields.count === 0) {
            tree.reserveStatic(row.name);
        }
    }
    for (let i: uint32 = 0; i < file.functions.count(); i += 1) {
        const name = layout.routines.at(file.functions.at(i));
        if (name.owner === null) {
            tree.reserveStatic(name.name);
        }
    }
    let link = new Link(tree, program, layout);
    for (let i: uint32 = 0; i < file.functions.count(); i += 1) {
        const refused = routine(link, layout.selection.facts.bodies.instance(file.functions.at(i)), new Host());
        if (refused !== null) {
            return refused;
        }
    }
    for (let i: uint32 = 0; i < file.arrows.count(); i += 1) {
        const id = file.arrows.at(i);
        const type = program.closure(id).type;
        const body = layout.selection.facts.bodies.closure(id);
        if (
            (layout.environments.variants.lookup(type.position, id.position) ?? 0) === 1 &&
            !layout.environments.independent(type, body) &&
            !usage.invokes(arrowPath(type)) &&
            !usage.invokes(layout.routines.closure(id))
        ) {
            continue;
        }
        const refused = routine(link, body, new Host());
        if (refused !== null) {
            return refused;
        }
    }
    return move(tree);
}
