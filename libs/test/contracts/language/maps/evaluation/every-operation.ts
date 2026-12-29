import { Map } from "common:collections";
function made(): uint32 {
    let a = new Map<string, uint32>();
    for (let i: uint32 = 0; i < 5; i += 1) a.set(`k${i}`, i * i);
    a.set("k1", 7);
    const x = a.remove("k2") ?? 0;
    const y = a.replace("k3", 1) ?? 0;
    const z = a.get("none") ?? 3;
    a["k4"] += 1;
    let sum: uint32 = 0;
    for (const entry of a) sum = sum * 10 + entry.value % 10;
    return x + y + z + sum + a.len();
}
const n: uint32 = comptime(made());
export function run(): void { const a: int32[n] = []; }