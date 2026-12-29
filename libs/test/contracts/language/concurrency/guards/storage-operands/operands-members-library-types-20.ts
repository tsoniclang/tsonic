import { Arc } from "common:arc";
import { Mutex } from "common:mutex";
function f(): void { const s = Arc; Mutex(1); }
export function main(): void {}