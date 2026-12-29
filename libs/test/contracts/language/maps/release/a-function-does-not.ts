import { Map } from "common:collections";
function send<T extends Send>(t: T): void {}
export function run(items: Map<string, () => void>): void { send(items); }