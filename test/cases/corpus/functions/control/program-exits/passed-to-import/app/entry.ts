import { twice as f } from "./math.js";

export function run(x: int32): int32 {
    return f(1) + f(x) + f(x + 1);
}