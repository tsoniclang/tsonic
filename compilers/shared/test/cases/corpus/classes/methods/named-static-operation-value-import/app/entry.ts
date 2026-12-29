import {Counter as Meter} from "./model";
export function run(x: int32): int32 {
  let m: Meter = Meter.build(x);
  return m.valueOf();
}