type Def<X, V extends W, W = int32> = V;
type U = Def<string>;
export function run(): int32 {
    const v: U = 7;
    return v;
}
