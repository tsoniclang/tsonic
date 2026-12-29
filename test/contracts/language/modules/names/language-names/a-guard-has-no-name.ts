import { Mutex, MutexGuard } from "common:mutex";
export function run(m: Mutex<int32>): void { let g = m.lock(); see(g); }
function see(g: MutexGuard<int32>): void {}