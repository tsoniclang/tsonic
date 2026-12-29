export function run<T extends Send>(value: owned<T>): void {}
function request(v: owned<int32>): void { run<int32>(move(v)); }
