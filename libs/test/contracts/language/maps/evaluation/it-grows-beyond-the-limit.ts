import { Set } from "common:collections";
function made(): uint32 { let a = new Set<uint32>(); let i: uint32 = 0; while (true) { a.insert(i); i += 1; } }
const n: uint32 = comptime(made());