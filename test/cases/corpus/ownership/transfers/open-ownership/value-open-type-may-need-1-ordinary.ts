function f<T>(x: owned<T>): void {}
export function main(): void {}
function request(v: owned<int32>): void { f<int32>(move(v)); }
