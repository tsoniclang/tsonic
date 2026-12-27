export class Pixel {
    red: int32;

    constructor(red: int32) {
        this.red = red;
    }
}

function advance(target: mut<int32>): void {
    target += 1;
}

export function tick(pixel: mut<Pixel>): int32 {
    advance(pixel.red);
    return pixel.red;
}
function select(count: mut<Pixel>, target: mut<Pixel>): mut<Pixel, target> {
    count.red += 1;
    return target;
}
function next(count: mut<Pixel>): int32 {
    count.red += 1;
    return count.red;
}
function pair(left: int32, right: int32): int32 { return left * 10 + right; }
export function run(counter: mut<Pixel>, pixel: mut<Pixel>): int32 {
    advance(select(counter, pixel).red);
    return pair(next(counter), next(counter));
}
export function checkRun(): int32[] {
    let pixel = new Pixel(41);
    let counter = new Pixel(0);
    const value = run(counter, pixel);
    return [value, counter.red, pixel.red];
}