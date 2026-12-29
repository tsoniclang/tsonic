import { Arc, Weak } from "common:arc";
function weak(): Weak<int32> { const owner = new Arc<int32>(9); return owner.downgrade(); }
export function run(): boolean { const w = weak(); return w.upgrade() === null; }