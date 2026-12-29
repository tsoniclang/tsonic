function need<T extends Add<int16,int32>>(x: T): void {}
export function run(): void { need<int32>(1); }
