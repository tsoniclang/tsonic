function a<T extends int32 | string>(x: T): void {}
function b<T extends (int32 | float64) & Copyable>(x: T): void {}
function c<T extends int32 | int32>(x: T): void {}
function d<T extends int32>(x: T): void {}
export function run(): int32 { return 1; }