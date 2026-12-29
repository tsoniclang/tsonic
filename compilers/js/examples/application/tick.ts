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
