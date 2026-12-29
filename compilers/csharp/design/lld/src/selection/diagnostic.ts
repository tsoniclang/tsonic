import { design } from "../../design.js";
import { Refusal, type SourceSite } from "@program/targets/refusal";

export const internalCode = "CSHARP_INTERNAL";

export function internal(reason: string, site: SourceSite | null): Refusal {
    design();
}
