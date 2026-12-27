function fail(): never { throw new Error("a"); }
function one<U>(a: () => U): void { }
export function run(): int32 { one(() => fail()); return 1; }