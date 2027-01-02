/** [lld] Only a structural question over a parameter needs a conditional
 * A Fields condition carries the record that describes the projection. It is the condition, not its record, that identifies a test.
 * record view. Use the question declared by shared, without testing the
 * supplied types for structural conformance again.
 */
import { design } from "../../design.js";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Needs } from "@program/targets/needs/sites";
import type { TypeId } from "@types/rows/type-rows";

export function question(program: Program, declared: Needs, index: uint32): TypeId | null {
    design();
}
