import { Atomic } from "common:atomic";
import { each } from "./native"; function touch<T>(x: T): void {} export function run(value: Atomic<int32>): void { each(i => { touch(value); }); }