class Keep<T extends Send & Sync> { constructor() {} }
export function f<T extends int32 | float64>(x: T): void { const k = new Keep<T>(); }