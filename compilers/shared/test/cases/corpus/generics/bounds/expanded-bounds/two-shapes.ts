type P = { n: int32 };
function f<T extends P | { n: string }>(x: T): void { }