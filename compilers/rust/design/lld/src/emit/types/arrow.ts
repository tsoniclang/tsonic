import type { OutputStructs } from "../../selection/structs.js";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { Usage } from "../../tree/usage.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Tree } from "../../tree/tree.js";
import type { Forms } from "./typing.js";

/** [lld]
 * The same scalar passed through a bare read slot has a reference in the open
 * pointer and its closed signature. Apply this before marking input lifetimes.
 * Keep shared and changing demands distinct for an exclusive callable. Propagate each through conversions. A shared dispatch never reaches a changing capture.
 * Collect selected callable uses and the callable public surface before writing modules. A demanded widening calls its supplier. The same demand determines invocation methods and stored capture bodies.
 * A bridge that receives a job invokes it. Record the written closure of that input, or the call of its stored carrier. A scoped worker calls its own routine and needs neither.
 * Record the public function pointer constructor separately from a captured callable or boxed adapter.
 * Owns: The code of an arrow.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

/** [lld] Record native call demands once before any module so later modules and exports can call an earlier stored body. */
export function callDemand(usage: mut<Usage>, program: Program, layout: mut<Layout>, structs: OutputStructs): void {
    design();
}

/** [lld] Supply native owner binding only for an exposed incoming callable. Keep generated driver callbacks on their concrete Stored constructor. */
export function arrow(tree: mut<Tree>, forms: Forms, id: TypeId, exposed: boolean): boolean {
    design();
}
