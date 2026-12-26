import { Refusal, type SourceSite } from "@program/targets/refusal";

// Preserve the origin for API callers. The command treats a broken
// invariant as a compiler failure, never as a user error.
export const internalCode = "CSHARP_INTERNAL";

export function internal(reason: string, site: SourceSite | null): Refusal {
    return new Refusal(internalCode, "internal: C# emission lost " + reason, site);
}
