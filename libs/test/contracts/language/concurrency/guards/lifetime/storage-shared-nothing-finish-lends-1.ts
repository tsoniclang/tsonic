import { Arc } from "common:arc";
class K { @finish end(this: owned<K>): void {} }
function f(): void { const k = new K(); const s = new Arc<K>(move(k)); }
export function main(): void {}