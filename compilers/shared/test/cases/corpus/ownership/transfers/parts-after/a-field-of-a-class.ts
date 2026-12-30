class Style implements Copy { w: int32; h: int32; constructor(w: int32, h: int32) { this.w = w; this.h = h; } }
function show(a: Style): int32 { return a.w * 10 + a.h; }
export function run(): int32 {
    let style = new Style(2, 4);
    const other = style;
    style.w = 3;
    return show(other);
}
