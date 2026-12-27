function f<T>(item: T, flag: boolean): int32 { if (flag) { return 1; } return 2; }
function f<U>(item: (x: U) => U, flag: boolean): int32 { if (flag) { return 3; } return 4; }
function inc(x: boolean): boolean { if (x) { return false; } return true; }
export function run(flag: boolean): int32 {
  const direct: int32 = f<boolean>(flag, flag);
  const callback: int32 = f<boolean>(inc, flag);
  return direct * 10 + callback;
}