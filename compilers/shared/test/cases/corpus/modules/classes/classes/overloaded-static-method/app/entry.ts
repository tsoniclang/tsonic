import { Stats } from "files";
export function f(): float64 { return Stats.of(1).size() + Stats.of("a").size(); }