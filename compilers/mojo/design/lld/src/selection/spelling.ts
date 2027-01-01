import type { ImplicitlyCopyable } from "@platform/core";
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

/** [lld] Apply the shared word formatter by role before the owning name table resolves collisions. Preserve underscores and source spellings when styling is disabled. Never change an external symbol or a name used as data. */
export class Spelling implements ImplicitlyCopyable {
    readonly enabled: boolean;
    constructor(enabled: boolean) {
        design();
    }
    value(text: string): string {
        design();
    }
    type(text: string): string {
        design();
    }
    routine(text: string): string {
        design();
    }
}
