import { Link } from "./frame/link.js";
import { Host } from "@program/targets/control/bodies";
import { move, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Refusal } from "@program/targets/refusal";
import type { Layout } from "../layout/layout.js";
import type { OutputModule } from "../selection/modules.js";
import { Tree } from "../tree/tree.js";
import { routine } from "./routine.js";

export function emitModule(program: Program, file: OutputModule, layout: Layout): Tree | Refusal {
    let tree = new Tree();
    let link = new Link(tree, program, layout);
    for (let i: uint32 = 0; i < file.functions.count(); i += 1) {
        const refused = routine(link, layout.selection.facts.bodies.instance(file.functions.at(i)), new Host());
        if (refused !== null) {
            return refused;
        }
    }
    for (let i: uint32 = 0; i < file.arrows.count(); i += 1) {
        const refused = routine(link, layout.selection.facts.bodies.closure(file.arrows.at(i)), new Host());
        if (refused !== null) {
            return refused;
        }
    }
    return move(tree);
}
