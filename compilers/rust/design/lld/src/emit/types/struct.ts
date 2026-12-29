/** [lld]
 * Owns: The struct of a class or a record with its release.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import type { mut } from "@platform/core";
import { design } from "../../../design.js";
import type { Layout } from "../../layout/layout.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { OutputStructs } from "../../selection/structs.js";

import { Tree } from "../../tree/tree.js";

export function emitTypes(program: Program, forms: mut<Layout>, structs: OutputStructs): Tree | Refusal {
    design();
}
