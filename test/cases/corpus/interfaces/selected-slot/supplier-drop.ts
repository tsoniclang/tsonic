import { record as note, notes } from "./boundary";
function tile(): void { note(4); } function unit(): void { note(1); }
interface Shape { area(): int32; }
class Tile implements Shape {
    area(): int32 { return 4; }
    @drop release(this: mut<Tile>): void { tile(); }
}
class Unit implements Shape {
    area(): int32 { return 1; }
    @drop release(this: mut<Unit>): void { unit(); }
}
function finish(s: owned<Shape>): void { s.area(); }
export function main(): void { finish(new Tile()); finish(new Unit()); }
export function events(): int32[] { return notes(); }