import { Copy, ThreadBound } from "lang:capabilities";
import { UnsafeCell, enclose, inspect, access } from "lang:cell";
import { unsafe } from "lang:unsafe";
import { replace as swapValue } from "./ownership";

export class Cell<T> implements ThreadBound {
    private readonly inner: UnsafeCell<T>;

    constructor(value: owned<T>) {
        this.inner = enclose(move(value));
    }

    // No callback or user-defined clone can run during this copy.
    get<U extends Copy>(this: Cell<U>): U {
        return unsafe(() => inspect(this.inner));
    }

    replace(value: owned<T>): origins<T, this> {
        return swapValue(
            unsafe(() => access(this.inner)),
            move(value),
        );
    }

    set(value: owned<T>): void {
        // Only the returned owner ends here, outside the interior loan.
        this.replace(move(value));
    }
}
