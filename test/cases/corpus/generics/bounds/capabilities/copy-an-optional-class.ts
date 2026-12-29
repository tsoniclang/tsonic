class Point implements Copy { x: int32; constructor(x: int32) { this.x = x; } }
function duplicate(x: Point | null): Point | null { return x.clone(); }
export function run(): int32 {
    const source = new Point(3);
    let other = duplicate(source);
    if (other === null || duplicate(null) !== null) return 0;
    other.x = 8;
    return source.x * 10 + other.x;
}