import { comptime, where } from "lang:comptime";
function valid(x: char): boolean { return x === char("é"); }
type Accent = char & where<valid, _>;
export function run(): string { const a = Accent(char("é")); return `${a}`; }
