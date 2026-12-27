import { mode } from "files";
export function run(): int32 { const w = "w"; return 10 * mode("r") + mode(w); }