
interface Shape { area(): int32; }
class UnitSquare implements Shape { area(): int32 { return 1; } }
class Tile implements Shape { area(): int32 { return 4; } }
class Other { area(): int32 { return 1; } } function take(s: Shape): void {}function run(): void {take(new Other());}export function main(): void {}