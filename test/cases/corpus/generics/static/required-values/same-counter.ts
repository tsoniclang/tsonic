class Meter { ticks: int32; constructor(n: int32) { this.ticks = n; } }
function next(m: owned<Meter>): Meter {
    let meter = move(m);
    meter.ticks++;
    return move(meter);
}
export function read(start: int32): int32 {
    const size = next(new Meter(0)).ticks;
    const row = new uint8[size]();
    const a = next(new Meter(start));
    const b = next(move(a));
    return int32(row.slice(0).count) * 100 + b.ticks;
}