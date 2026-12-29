import { Arc } from "common:arc";
import { Map } from "common:collections";
import { tied } from "native";
function send<T extends Send>(t: T): void {}
class K { @drop close(this: mut<K>): void { tied(); } }
class A { go(m: mut<Map<int32, Arc<K>>>, k: owned<Arc<K>>): void { m.set(1, move(k)); } }
export function run(): void { send(new A()); }