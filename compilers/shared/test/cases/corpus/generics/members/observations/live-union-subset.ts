import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";
class Token {}
function twice<U extends Clone>(v: U): U { return v.clone(); }
function display<T>(x: T): int32 {
  if (has<Clone>(x)) {
    const y: T = twice(x);
    return 1;
  }
  return 2;
}
export function run(): int32 {
    return display<int32 | string | Token>(1) * 100 + display<int32 | string | Token>("s") * 10 + display<int32 | string | Token>(new Token());
}
