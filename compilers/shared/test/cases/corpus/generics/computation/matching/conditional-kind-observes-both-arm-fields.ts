import { Add } from "lang:capabilities";

class Fast<T> {
    early: int32;
    constructor() {
        this.early = 4;
    }
}

class Slow<T> {
    late: int32;
    constructor() {
        this.late = 3;
    }
}

type Kind<X> = X extends Add ? Fast<X> : Slow<X>;

export function run(): int32 {
    const fast: Kind<int32> = new Fast<int32>();
    const slow: Kind<boolean> = new Slow<boolean>();
    return fast.early + slow.late;
}
