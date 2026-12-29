interface Combiner {
    combine(tail: int32): int32;
}
class Pair implements Combiner {
    readonly value: int32;
    constructor(value: int32) {
        this.value = value;
    }
    combine(tail: int32): int32 {
        return this.value * 100 + tail;
    }
}
function make(log: mut<int32>): Combiner {
    log += 1;
    return new Pair(log * 10);
}
function bump(log: mut<int32>, step: int32): int32 {
    log += step;
    return log;
}
export function f(step: int32): int32 {
    let log = 0;
    return make(log).combine(bump(log, step)) * 10 + log;
}