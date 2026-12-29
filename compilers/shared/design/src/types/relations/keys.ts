import { design } from "../../design.js";
import type { Types } from "../formation/formation.js";
import type { BuiltIn } from "../builtins/operations.js";
import { type TypeId } from "../rows/type-rows.js";
export function allowed(types: Types, operation: BuiltIn, type: TypeId): boolean {
    design();
}
