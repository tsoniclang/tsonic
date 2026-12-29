
interface Shape { area(): int32; }
class UnitSquare implements Shape { area(): int32 { return 1; } }
class Tile implements Shape { area(): int32 { return 4; } }
interface Tag<T> {} class Mark implements Tag<string> {} function take(s: Tag<int32>): void {}function run(): void {take(new Mark());}export function main(): void {}