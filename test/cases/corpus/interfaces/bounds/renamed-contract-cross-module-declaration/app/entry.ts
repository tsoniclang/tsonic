import type {Show as Foreign} from "./library";
interface Show {show():string;}
class Pixel implements Foreign {
  constructor() {}
  show(): int32 { return 3; }
}
type Only<T extends Foreign> = T;
type Ok = Only<Pixel>;
function show<T extends Foreign>(x: T): int32 { return x.show(); }
export function run(x: int32): int32 {
  const p: Ok = new Pixel();
  return show(p) + x;
}