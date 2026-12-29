import { Map, Set } from "common:collections";
function send<T extends Send>(t: T): void {}
export function run(items: Map<string, int32>, names: Set<string>): void { send(items); send(names); }