interface S { area(): int32; }
class A implements S { area(): int32 { return 3; } }
class B implements S { area(): int32 { return 7; } }
function same(x: mut<S>): mut<S, x> { return x; }
function replace(x: mut<S>): void { x = new B(); }
export function run(): int32 {
    let shape: S = new A();
    const before = shape.area();
    replace(same(shape));
    return 10 * before + shape.area();
}