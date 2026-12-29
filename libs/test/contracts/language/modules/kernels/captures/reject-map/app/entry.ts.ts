import { Map } from "common:collections";
import { each } from "./native"; function touch<T>(x: T): void {} export function run(value: Map<string,int32>): void { each(i => { touch(value); }); }