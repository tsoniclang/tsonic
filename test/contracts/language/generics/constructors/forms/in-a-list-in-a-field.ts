import { Arc } from "common:arc";
import { Map } from "common:collections";
class A { f: Map<int32, () => int32>[]; constructor() { this.f = [new Map<int32, () => int32>()]; } }
export function run(): A { const n = new Arc<int32>(1); let a = new A(); a.f[0].set(1, () => n.value); return move(a); }