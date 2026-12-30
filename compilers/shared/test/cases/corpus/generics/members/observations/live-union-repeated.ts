import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";
class Token {}
function twice<U extends Clone>(v: U): U { return v.clone(); }
function display<T>(x: T): int32 {
  if (has<Clone>(x)) {
    const a: T = twice(x);
    const b: T = twice(x);
    return 1;
  }
  return 2;
}
export function run(): int32 {
  const a: int32 = display<int32 | Token>(1);
  const b: int32 = display<int32 | Token>(1);
  return a + b;
}
