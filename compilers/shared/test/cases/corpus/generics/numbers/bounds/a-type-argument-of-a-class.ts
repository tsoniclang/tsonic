class Keep<T extends int32 | float64> { constructor() {} }
export function f(): void { const k = new Keep<int8>(); }
export function g(x: Keep<string>): void {}