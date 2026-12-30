function increase<T extends Add<int32>>(x: T): T { return x + 1; }
export function run(): int32 { return increase<int32>(10); }
