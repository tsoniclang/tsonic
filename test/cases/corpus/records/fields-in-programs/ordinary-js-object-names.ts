type Odd = { __proto__: int32, constructor: int32, toString: int32, then: int32 };
function twice(odd: Odd): Odd { let next = odd.clone(); next.__proto__ *= 2; next.constructor += 1; return next; }
export function go(n: int32): Odd { const odd: Odd = { constructor: 1, __proto__: n, then: 4, toString: 3 }; return twice(odd); }
export function read(odd: Odd): int32 { return odd.__proto__ * 1000 + odd.constructor * 100 + odd.toString * 10 + odd.then; }
export function goRead(n: int32): int32 {
    const odd = go(n);
    return read(odd);
}