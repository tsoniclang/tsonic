class Point implements ImplicitlyCopyable { x: int32; constructor(x: int32) { this.x = x; } }
function clone(x: Point | null): Point | null { return copy(x); }
export function run(): int32 {
    const source = new Point(3);
    let other = clone(source);
    if (other === null || clone(null) !== null) return 0;
    other.x = 8;
    return source.x * 10 + other.x;
}