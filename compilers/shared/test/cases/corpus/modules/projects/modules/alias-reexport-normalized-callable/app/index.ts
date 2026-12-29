import { type Shape as Answer, run } from "./public.js";
import { evaluate as local } from "./geometry/../point.js";
import { type Value } from "./po\u0069nt.js";
function check(value: Answer): Answer { return value; }
function again(value: Value): Value { return local(value); }
export function combine(x: int32): int32 {
  const a: Answer = run(x);
  const b: Value = again(x);
  return check(a) + b;
}