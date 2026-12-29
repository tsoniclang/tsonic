class C { constructor() {} }
export function run<T extends { c: C }>(x: owned<T>): C { return move(x.c); }