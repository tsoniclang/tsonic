import { type Flag } from "./point";
export type Native = int32;
export function read(b: boolean): int32 {
  if (b) { const value: Flag = 1; return value; }
  const value: Flag = 2;
  return value;
}