class N { m: (() => int32)[]; constructor(k: owned<() => int32>) { this.m = []; this.m.add(move(k)); } }
export function run(): N { const n = new Shared<int32>(1); return new N(() => n.value); }