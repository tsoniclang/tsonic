import { typefn } from "lang:comptime";

interface Ranked {
    rank(): int32;
}

class Only implements Ranked {
    rank(): int32 {
        return 1;
    }
}

class AnyBox<T> {}

class Loose<F extends typefn<[Only]>> {
    value: int32;
    constructor() {
        this.value = 7;
    }
}

type Run<H extends typefn<[F: typefn<[Ranked]>]>> = H<AnyBox>;
type Result = Run<Loose>;

export function run(): int32 {
    const x: Result = new Loose<AnyBox>();
    return x.value;
}
