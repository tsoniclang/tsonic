import { Stats } from "files";
export function run(): float64 { return new Stats("file").time("utc"); }