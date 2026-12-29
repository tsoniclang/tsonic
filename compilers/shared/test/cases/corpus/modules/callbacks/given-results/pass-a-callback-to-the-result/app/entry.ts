import { cors, record, drain } from "g";
export function run(): int32 { const f = cors(); f(3, () => { record(7); }); return drain(); }