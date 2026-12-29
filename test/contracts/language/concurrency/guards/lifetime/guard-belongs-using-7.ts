import { Mutex } from "common:mutex";
function f(m: Mutex<int32>): void { using a = m; }
export function main(): void {}