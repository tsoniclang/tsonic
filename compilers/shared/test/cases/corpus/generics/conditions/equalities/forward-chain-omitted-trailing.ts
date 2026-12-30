type Chain<X, V extends W, W extends X> = V;
type U = Chain<int32>;
export function run(): int32 {
    const v: U = 7;
    return v;
}
