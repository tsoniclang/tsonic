import { Tx, drain } from "./boundary";
export function run(n: int32): int32 {
    const tx = new Tx(n);
    move(tx).end();
    return drain();
}