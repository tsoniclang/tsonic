export class Fixed implements ImplicitlyCopyable { readonly x: int32; readonly y: int32; constructor(x: int32, y: int32) { this.x = x; this.y = y; } }
export class Point implements ImplicitlyCopyable { readonly x: int32; y: int32; constructor(x: int32, y: int32) { this.x = x; this.y = y; } }
class Forward {
    fixed(p: Fixed): Fixed { return p; }
    open(p: Point): Point { return p; }
}
const through = new Forward();
const fixed = new Fixed(1, 2);
const open = new Point(1, 2);
export function oneFixed(): Fixed { return fixed; }
export function otherFixed(p: Fixed): Fixed { return p.x === 1 ? fixed : p; }
export function viaFixed(): Fixed { return through.fixed(fixed); }
export function viaOpen(): Point { return through.open(open); }
export function oneOpen(): Point { return open; }
export function otherOpen(p: Point): Point { return p.x === 1 ? open : p; }
export function run(): int32[] {
    let first = oneOpen();
    let second = otherOpen(first);
    let third = viaOpen();
    first.y = 5;
    second.y = 7;
    third.y = 9;
    return [first.y, second.y, third.y, viaOpen().y, oneOpen().y, otherOpen(first).y, otherFixed(oneFixed()).y, viaFixed().y];
}