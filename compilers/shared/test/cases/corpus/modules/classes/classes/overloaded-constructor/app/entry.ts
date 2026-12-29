import { Stats } from "files";
export function f(): float64 { return new Stats("a").size() + new Stats(1).size(); }