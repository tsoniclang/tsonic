class Point implements ImplicitlyCopyable {
    x: int32;
    constructor(x: int32) { this.x = x; }
}
@reference class Camera {}
export function duplicate(): int32 {
    const original = new Point(1);
    let other = original;
    other.x = 2;
    return original.x * 10 + other.x;
}
export function transfer(camera: owned<Camera>): Camera { return move(camera); }
export function scalar(n: owned<int32>): int32 { return move(n); }

export function moved(): boolean {
    const original = new Camera();
    const other = new Camera();
    const passed = transfer(move(other));
    return original !== passed;
}