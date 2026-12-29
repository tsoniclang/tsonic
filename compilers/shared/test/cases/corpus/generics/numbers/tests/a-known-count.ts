class Work { constructor() {} @finish done(this: owned<Work>): void {} }
export function f<T extends int8 | int64>(x: T): T { const w = new Work(); const z = x << 7; move(w).done(); return z; }