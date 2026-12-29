interface Shape { area(): int32; }
class UnitSquare implements Shape { area(): int32 { return 1; } }
class Tile implements Shape { area(): int32 { return 4; } }
function measure<T extends Shape>(s: T): int32 { return s.area(); }
function read(s: Shape): int32 { return s.area(); }
function pick(large: boolean): Shape {
    if (large) return new Tile();
    return new UnitSquare();
}

    function pickOnce(large: owned<boolean>, count: mut<int32>): Shape {
        count += 1;
        if (large) return new Tile();
        return new UnitSquare();
    }
    export function area(large: boolean): int32 { return read(pick(large)); }
    export function receiver(large: boolean): int32 {
        let count: int32 = 0;
        const value = pickOnce(large, count).area();
        return count * 10 + value;
    }
    export function forwarded(large: boolean): int32 { return measure<Shape>(pick(large)); }
    export function direct(): int32 { return measure(new Tile()) * 10 + measure(new UnitSquare()); }
    export function early(): int32 { return comptime(read(pick(true))) * 10 + comptime(read(pick(false))); }
    function exact(s: Tile | Shape): boolean { return is<Tile>(s); }
    function present(s: Shape | null): boolean { return is<Shape>(s); }
    export function arms(): boolean {
        return exact(new Tile()) && !exact(pick(true)) && present(new Tile()) && !present(null);
    }