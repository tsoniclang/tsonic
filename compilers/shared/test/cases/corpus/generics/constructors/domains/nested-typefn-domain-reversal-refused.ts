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

class Strict<F extends typefn<1>> {}

type Run<H extends typefn<[F: typefn<[Ranked]>]>> = H<AnyBox>;
type Result = Run<Strict>;

export function run(): int32 {
    return 0;
}
