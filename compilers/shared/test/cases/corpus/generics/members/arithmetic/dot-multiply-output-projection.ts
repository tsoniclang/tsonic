import { Multiply } from "lang:capabilities";
import { operators } from "lang:arithmetic";

class Vector {
    x: float64;
    y: float64;
    constructor(x: float64, y: float64) {
        this.x = x;
        this.y = y;
    }
    static [operators.multiply](left: Vector, right: Vector): float64 {
        return left.x * right.x + left.y * right.y;
    }
}

type Product<X> = X extends Multiply<Vector, infer R> ? R : never;

function dot<X extends Multiply<Vector, float64>>(left: X, right: Vector): Product<X> {
    return left * right;
}

export function run(): int32 {
    const value = dot<Vector>(new Vector(1.0, 2.0), new Vector(3.0, 4.0));
    return value === 11.0 ? 11 : 0;
}
