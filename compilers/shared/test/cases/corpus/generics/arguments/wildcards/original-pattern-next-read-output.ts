class Pair<A,B> { constructor() {} }
function label(value: Pair<int32,string>|Pair<int32,boolean>|Pair<int64,boolean>): int32 {
  if (is<Pair<int32,string>>(value)) { return 1; }
  if (is<Pair<int32,_>>(value)) { return 2; }
  return 3;
}
export function run(n: int32): int32 {
  if (n > 1) {
    let v = new Pair<int32,boolean>();
    return label(v) * 10 + n;
  }
  if (n > 0) {
    let v = new Pair<int32,string>();
    return label(v) * 10 + n;
  }
  let v = new Pair<int64,boolean>();
  return label(v) * 10 + n;
}