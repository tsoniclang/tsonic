import { UnsafeCell, enclose, access, inspect } from "lang:cell";
import { ThreadBound } from "lang:capabilities";
import { replace } from "lang:storage";
import { unsafe } from "lang:unsafe";

class Counter implements ThreadBound {
    private readonly value: UnsafeCell<uint32>;
    constructor() {
        this.value = enclose<uint32>(0);
    }
    bump(): uint32 {
        const n: uint32 = unsafe(() => inspect(this.value));
        return replace(
            unsafe(() => access(this.value)),
            n + 1,
        );
    }
}
export function main(): void {
    const c = new Counter();
    if (c.bump() !== 0 || c.bump() !== 1) {
        throw new Error("Lost count");
    }
}
