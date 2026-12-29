import { all, record, drain } from "g";
export function run(): int32 { all([() => { record(2); }, () => { record(5); }]); return drain(); }