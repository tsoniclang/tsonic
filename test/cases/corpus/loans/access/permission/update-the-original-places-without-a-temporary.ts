class Pixel { red: int32; constructor() { this.red = 1; } }
function advance(value: mut<int32>): void { value += 1; }
function clear(x: mut<int32 | null>): void { x = null; }
export function run(): int32 {
    let sample = new Pixel();
    let n: int32 = 3;
    let nullable: int32 | null = 1;
    advance(sample.red);
    advance(n);
    clear(nullable);
    return nullable === null ? 10 * sample.red + n : -1;
}