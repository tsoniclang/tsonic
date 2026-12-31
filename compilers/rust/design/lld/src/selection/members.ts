/** [lld]
 * Owns: Selected class and routine names, constructor and method collisions.
 * Excludes: Rediscovering selection, reachability or effects.
 */

import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import { StructNames } from "../layout/class.js";
import type { Selected } from "./exports.js";
import { ItemNames } from "../layout/layout.js";
import { RoutineName } from "../tree/routine.js";
import type { OutputModules } from "./modules.js";

export function structNames(program: Program, selected: Selected | null, modules: OutputModules | null): StructNames {
    design();
}

export function itemNames(program: Program, output: Selected, modules: OutputModules): ItemNames {
    design();
}

export function routinePath(item: RoutineName): string {
    design();
}
