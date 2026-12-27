interface S { area(): int32; }
class K implements S { area(): int32 { return 1; } @finish done(this: owned<K>): void {} }
export function f(): void { const g = (): S => new K(); g(); }