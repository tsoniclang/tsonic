import { Unknown } from "common:interop";
function fail(): never { throw new Error("end"); }
export function run(): int32 {
    try { const value = Unknown.from(fail()); }
    catch (e) { if (e.message === "end") return 1; }
    return 0;
}