interface A {}
interface B {}
interface C {}
interface D {}
function product<T extends (A & C) | (A & D) | (B & C) | (B & D)>(): int32 {
    return 1;
}
function combine<X extends (A | B) & (C | D)>(): int32 {
    return product<X>();
}
export function run(): int32 {
    return 0;
}
