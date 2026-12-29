
interface Value { read(): int32; }
interface Other { read(): int32; }
class Both implements Value, Other { read(): int32 { return 1; } }
interface Bound { same(other: this): boolean; } function f(x: Bound): void {}export function main(): void {}