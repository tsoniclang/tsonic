import { Mutex } from "common:mutex";
function f(): void { new Mutex<int32>(1); }
export function main(): void {}