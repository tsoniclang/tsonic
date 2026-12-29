import { Map } from "common:collections";
export function run(n: int32): int32 {
  let ages: Map<string, int32> = new Map<string, int32>();
  ages.set("a", n);
  ages.set("b", n + 2);
  let first: int32 = 0;
  for (const entry of ages) {
    first = first + entry.value;
  }
  let second: int32 = 0;
  for (const entry of ages) {
    second = second + entry.value;
  }
  return first * 100 + second;
}