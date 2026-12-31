interface A {}
interface B {}
interface C {}
interface D {}
class Left implements A, D {}
function goal<T extends (B | A) & (D | C)>(): int32 {
    return 9;
}
function forward<X extends (A | B) & (C | D)>(): int32 {
    return goal<X>();
}
export function run(): int32 {
    return forward<Left>();
}
