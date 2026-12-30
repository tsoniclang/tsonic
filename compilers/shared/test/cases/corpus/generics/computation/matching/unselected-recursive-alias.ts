import { Copy } from "lang:capabilities";
type Loop<X> = X extends Copy ? X : Loop<X>;
export function run(): int32 {
    const n: Loop<int32> = 5;
    return n;
}
