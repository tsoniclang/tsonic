function stop(slot: int32): never { throw new Error("arm"); }
function write(first: mut<int32>, second: int32): int32 {
  first = first + second;
  return first;
}
export function run(x: int32): int32 {
  let value: int32 = x;
  return write(value, false ? stop(value) : 2);
}