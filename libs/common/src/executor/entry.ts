import { once } from "lang:ownership";
import { unsafe } from "lang:unsafe";
import { Executor } from "platform:loop";

// Only thread exit retires thread slots. A failing close takes
// precedence over a pending exception from enter.
export function enter(body: owned<once<() => void>>): void {
    let executor = unsafe(() => new Executor());
    try {
        unsafe(() => executor.enter(move(body)));
    } finally {
        unsafe(() => executor.close());
    }
}
