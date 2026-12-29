import { Map } from "common:collections";

// Refuse the indicated use. Optional lookup requires a NonNull value. Required indexing accepts null.
export function main(): void {
    let m = new Map<string, uint32 | null>();
    m.set("stored", null);
    m.get("stored");
}
