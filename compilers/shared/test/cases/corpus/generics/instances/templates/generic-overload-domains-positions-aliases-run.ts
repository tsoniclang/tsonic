type Both<A,B> = (left:A) => (right:B) => A | B;
function f<T,U>(callback: Both<T,U>, flag: boolean): int32 { if (flag) { return 1; } return 2; }
function f<T,U>(callback: Both<U,T>, flag: boolean): int32 { if (flag) { return 3; } return 4; }
function f<T,U,V>(callback: Both<T,U>, flag: boolean): int32 { if (flag) { return 5; } return 6; }
function innerForString(right: string): boolean | string { return right; }
function innerForBool(right: boolean): boolean | string { return right; }
function leftBool(left: boolean): (right: string) => boolean | string { return innerForString; }
function leftString(left: string): (right: boolean) => boolean | string { return innerForBool; }
export function run(flag: boolean): int32 {
  const first: int32 = f<boolean, string>(leftBool, flag);
  const second: int32 = f<boolean, string>(leftString, flag);
  const third: int32 = f<boolean, string, int32>(leftBool, flag);
  return first * 100 + second * 10 + third;
}