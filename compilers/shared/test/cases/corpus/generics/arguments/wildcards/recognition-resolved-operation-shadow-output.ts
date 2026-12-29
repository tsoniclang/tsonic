class Pair<A,B> { constructor() {} }
type _ = string;
function check(value: Pair<string,string>|Pair<boolean,string>): boolean {
  return (is)<Pair<_,_>>(value);
}
function ordinary(value: _): string { return value; }
export function run(flag: boolean): int32 {
  if (flag) {
    let v = new Pair<string,string>();
    if (check(v) && ordinary("yes") === "yes") { return 7; }
    return 6;
  }
  let w = new Pair<boolean,string>();
  if (check(w)) { return 8; }
  return 9;
}