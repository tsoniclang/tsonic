import { Add as Plus } from "lang:capabilities";
import { Add as Sum } from "lang:all";
function add<X extends Plus & Sum>(x: X): X {
    return x + x;
}
export function run(): int32 {
    return add(3);
}
