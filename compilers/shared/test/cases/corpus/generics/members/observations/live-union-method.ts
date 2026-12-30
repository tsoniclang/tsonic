import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";

class Token {}

class Copier {
    twice<U extends Clone>(v: U): origins<U, never> {
        return v.clone();
    }
}

function display<T>(x: T): int32 {
    if (has<Clone>(x)) {
        const y: T = new Copier().twice(x);
        return 1;
    }
    return 2;
}

export function run(): int32 {
    return display<int32 | Token>(1) * 10 + display<int32 | Token>(new Token());
}
