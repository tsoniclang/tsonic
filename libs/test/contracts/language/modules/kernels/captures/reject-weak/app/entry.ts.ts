import { Weak } from "common:arc";
import { each } from "./native"; function touch<T>(x: T): void {} export function run(value: Weak<int32>): void { each(i => { touch(value); }); }