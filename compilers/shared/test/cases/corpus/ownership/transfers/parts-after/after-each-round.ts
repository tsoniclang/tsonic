class Style implements Copy { w: int32; constructor(w: int32) { this.w = w; } }
export function run(): int32 {
    let style = new Style(1);
    let sum: int32 = 0;
    for (let i: int32 = 0; i < 3; i += 1) {
        const before = style;
        style.w = before.w * 2 + i;
        sum = sum * 10 + before.w;
    }
    return sum;
}
