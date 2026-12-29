import { type Src, It } from "lib";
function named<S extends Src<int32>>(s: S): boolean { return s.name() === "a"; }
export function run(): boolean { const s = new It<int32>(); return named(s); }