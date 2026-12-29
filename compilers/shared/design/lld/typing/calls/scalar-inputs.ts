/** [lld]
 * Owns: Whether a call can need a separate choice for each scalar type
 * Excludes: Making the choices
 */

import { design } from "../../design.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type uint32 } from "../../platform/core.js";
import type { Context } from "../context/context.js";

export function scalarInput(context: Context, declaration: DeclarationId, position: uint32): boolean {
    design();
}

export function checksMembers(context: Context, declaration: DeclarationId, count: uint32): boolean {
    design();
}
