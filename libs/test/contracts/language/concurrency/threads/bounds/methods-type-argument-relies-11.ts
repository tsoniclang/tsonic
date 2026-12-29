import { Arc } from "common:arc";
async function pau(): Task<int32> { return 1; }
async function f(): Task<int32> { const s = new S2(); await pau(); s; return 1; }
class S2 { v: Arc<Task<int32>>; constructor() { this.v = new Arc<Task<int32>>(pau()); } }
export function main(): void {}