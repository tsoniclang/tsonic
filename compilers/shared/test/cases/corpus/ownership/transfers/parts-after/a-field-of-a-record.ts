function show(a: { w: int32 }): int32 { return a.w; }
export function run(): int32 {
    let style = { w: 2 };
    const other = style;
    style.w = 3;
    return show(other);
}
