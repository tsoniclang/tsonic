import { Mutex } from "common:mutex";
export function run(m: Mutex<int32>): void {let a=m.lock();let b=m.lock();}