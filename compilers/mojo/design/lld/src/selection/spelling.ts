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

/** [lld] Use only the public provenance of the leading proposal. Start at two beside an authored spelling and one for an entirely generated name, equally for a local and its suspended field. */
export function initialSuffix(names: Suggestion): uint32 {
    design();
}
