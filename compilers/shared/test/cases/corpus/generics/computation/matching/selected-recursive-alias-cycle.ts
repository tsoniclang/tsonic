import { Copy } from "lang:capabilities";
type Loop<X> = X extends Copy ? Loop<X> : X;
export function run(): int32 {
    const x: Loop<int32> = 1;
    return x;
}
