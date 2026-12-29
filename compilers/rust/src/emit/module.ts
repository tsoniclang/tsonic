import { move, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Refusal } from "@program/targets/refusal";
import type { Layout } from "../layout/layout.js";
import type { OutputModule } from "../selection/modules.js";
import { Tree } from "../tree/tree.js";
import { routine } from "./routine.js";

export function emitModule(program: Program, file: OutputModule, layout: Layout): Tree | Refusal {
    let tree = new Tree();
    tree.installed = layout.selection.driver.executor !== null;
    for (let i: uint32 = 0; i < file.functions.count(); i += 1) {
        const refused = routine(tree, program, file.functions.at(i), layout);
        if (refused !== null) {
            return refused;
        }
    }
    for (let i: uint32 = 0; i < file.arrows.count(); i += 1) {
        const refused = routine(tree, program, file.arrows.at(i), layout);
        if (refused !== null) {
            return refused;
        }
    }
    return move(tree);
}
