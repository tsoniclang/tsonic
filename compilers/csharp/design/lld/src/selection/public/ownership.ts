import { design } from "../../../design.js";
import type { TypeContents } from "@program/types/type-contents";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";

/** [lld] Choose a disposable public handle for identity or an eligible source class whose owned contents have restricted fields or explicit hooks. Read hasRestrictedField and hasExplicitHook directly. */
export function needsHandle(program: Program, contents: TypeContents, type: TypeId): boolean {
    design();
}
