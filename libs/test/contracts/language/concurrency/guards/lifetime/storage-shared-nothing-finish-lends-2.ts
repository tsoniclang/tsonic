import { Arc } from "common:arc";
class K { @finish end(this: owned<K>): void {} }
function f(s: Arc<K>): void { }
export function main(): void {}