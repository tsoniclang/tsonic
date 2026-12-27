
interface Shape { area(): int32; }
class UnitSquare implements Shape { area(): int32 { return 1; } }
class Tile implements Shape { area(): int32 { return 4; } }
function take(s: mut<Shape>): void {}function run(): void {let t = new Tile(); take(t);}export function main(): void {}