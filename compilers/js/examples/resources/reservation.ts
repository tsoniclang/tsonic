import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
function reserve(current: owned<Arc<Atomic<int32>>>, reset: boolean): Arc<Atomic<int32>> {
    try {
        return move(current);
    } finally {
        if (reset) {
            return new Arc<Atomic<int32>>(new Atomic<int32>(0));
        }
    }
}

export function start(initial: int32, reset: boolean): int32 {
    const current = new Arc<Atomic<int32>>(new Atomic<int32>(initial));
    const selected = reserve(move(current), reset);
    return selected.value.load();
}
