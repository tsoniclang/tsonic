class Pixel implements ImplicitlyCopyable { v: int32; constructor(v: int32) { this.v = v; } }
class Image implements Copyable { v: int32; constructor(v: int32) { this.v = v; } }

class Box<T extends Copyable> implements Copyable {
    field: T;
    constructor(value: T) { this.field = copy(value); }
}
type Token<T extends ImplicitlyCopyable> = boolean;
type Good = Token<Pixel | int64>;
type Good2 = Box<Image>;
type Forward<T extends ImplicitlyCopyable> = Box<T>;
function make(img: Image): int32 { const p: Forward<Pixel> = new Box<Pixel>(new Pixel(img.v + 3)); return p.field.v; }
export function run(n: int32): int32 {
    let b: Good2 = new Box<Image>(new Image(n));
    const use: Good = true; return use ? make(new Image(n)) + b.field.v : 0;
}