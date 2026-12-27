function opt<T>(v: owned<T>): T | null { return move(v); }
export function f(): void {}