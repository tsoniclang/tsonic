import { NonNull } from "lang:capabilities";
class Cell<Item> {}
type Inner<X> = Cell<X> extends Cell<(infer T extends NonNull) | null> ? T : X;
function value(x: Inner<int32 | string | null>): int32 {
    switch (x) {
        case is<int32>:
            return x;
        case is<string>:
            return 1;
    }
}
export function run(): int32 {
    return value(7) + value("x");
}
