import { Mutex } from "common:mutex";
import { each } from "./native"; function touch<T>(x: T): void {} export function run(value: Mutex<int32>): void { each(i => { touch(value); }); }