import { drain, record, started } from "./boundary";

function* items(): Sequence<int32> {
    try {
        record(10);
        yield 1;
        yield 2;
        yield 3;
    } finally {
        record(1);
    }
}

function* rest(xs: owned<Sequence<int32>>): Sequence<int32> {
    yield* move(xs);
}

export function run(stop: boolean): int32 {
    let seen: int32 = 0;
    for (const n of rest(started(items()))) {
        seen = seen * 10 + n;
        if (stop) break;
    }
    return seen * 100 + drain();
}
