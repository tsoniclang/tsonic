import { design } from "../../design.js";
import type { uint32 } from "@platform/core";
import type { Suggestion } from "@program/targets/selection/suggestions";

/** [lld] Prefer the exact authored name, otherwise join shared words with underscores. */
export function valueName(names: Suggestion, position: uint32): string {
    design();
}

/** [lld] Preserve the authored prefix unchanged. Capitalize generated words at component boundaries. */
export function typeName(authored: string, generated: string): string {
    design();
}
