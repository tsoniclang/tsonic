import { Clone } from "lang:capabilities";
import { has } from "lang:comptime";
class Token {}
class Box<V> {}
function boxed<U extends Clone>(v: U): Box<U> { return new Box<U>(); }
function display<T>(x: T): int32 {
  if (has<Clone>(x)) {
    const y: Box<T> = boxed(x);
    return 1;
  }
  return 2;
}
export function run(): int32 { return display<int32 | Token>(1); }
