
interface Value { read(): int32; }
interface Other { read(): int32; }
class Both implements Value, Other { read(): int32 { return 1; } }
interface Bound { read<T>(n: T): void; } function f(x: Bound): void {}export function main(): void {}