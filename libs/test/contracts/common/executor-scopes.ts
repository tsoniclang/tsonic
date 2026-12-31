import { worker } from "common:executor/driver";
import { executor, slot } from "common:threads";

function first(value: uint32): uint32 {
    const local = slot<uint32>(executor, (): uint32 => value);
    return local.value;
}

export function main(): void {
    if (first(7) !== 7) {
        throw new Error("initial parent slot");
    }
    worker((): void => {
        if (first(11) !== 11 || first(13) !== 11) {
            throw new Error("worker slot");
        }
    });
    if (first(17) !== 7) {
        throw new Error("parent slot after worker");
    }
}
