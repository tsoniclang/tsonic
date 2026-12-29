import { Arc } from "common:arc";
@reference class D { all: (() => int32)[]; constructor() { this.all = []; } }
export function run(): D | null { let c: D | null = new D(); const n = new Arc<int32>(1); if (c !== null) c.all.push(() => n.value); return move(c); }