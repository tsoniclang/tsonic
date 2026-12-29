import { get, record, drain } from "./native.ts";
export function run(): int32 { const f = get(); f(() => { record(4); }); return drain(); }