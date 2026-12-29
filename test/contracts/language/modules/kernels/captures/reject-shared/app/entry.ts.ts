import { Arc } from "common:arc";
import { each } from "./native"; function touch<T>(x: T): void {} export function run(value: Arc<int32>): void { each(i => { touch(value); }); }