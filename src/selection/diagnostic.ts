import { Refusal, type SourceSite } from "@program/targets/refusal";
import { concat } from "../platform/format.js";

// Keep the checked source location for API callers. The command sends
// these through Output.fail and never treats them as a source refusal.
export const internalCode = "RUST_INTERNAL";

export function internal(invariant: string, site: SourceSite | null): Refusal {
    return new Refusal(internalCode, concat("internal: Rust emission lost ", invariant), site);
}
