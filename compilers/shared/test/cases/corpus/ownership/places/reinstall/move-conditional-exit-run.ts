function restore(flag: boolean): int32 {
  let value: int32 = 1;
  if (flag) move(value);
  else return 0;
  value = 2;
  return value;
}
export function run(flag: boolean): int32 {
  return restore(flag);
}