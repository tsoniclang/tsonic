import { Mutex } from "common:mutex";
function send<T extends Send>(value: T): void {}
export function run(value: Mutex<Task<int32>>): void { send(value); }