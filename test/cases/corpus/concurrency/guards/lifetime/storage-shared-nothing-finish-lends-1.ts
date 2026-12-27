class K { @finish end(this: owned<K>): void {} }
function f(): void { const k = new K(); const s = new Shared<K>(move(k)); }
export function main(): void {}