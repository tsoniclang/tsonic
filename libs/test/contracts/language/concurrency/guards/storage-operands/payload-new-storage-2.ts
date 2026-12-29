import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";
function f(): void { new Atomic<uint8>(3); new Arc<uint8 | null>(3); new Mutex<float64>(1); }
export function main(): void {}