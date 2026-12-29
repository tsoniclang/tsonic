function put<T>(to: mut<T[]>, t: owned<T>): void {
  to.push(move(t));
}
export function run(n: int32): int32 {
  let items: int32[] = [n];
  put<int32>(items, n + 1);
  let flags: boolean[] = [];
    put<boolean>(flags, true);
    if (!flags[0]) return -1;
    let total: int32 = 0;
  for (const item of items) {
    total = total * 10 + item;
  }
  return total;
}