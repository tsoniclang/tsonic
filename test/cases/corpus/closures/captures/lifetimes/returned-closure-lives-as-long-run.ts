function make(n: int32): () => int32 {
  let x = n + 1;
  return move(() => x);
}
export function run(n: int32): int32 {
  let k = make(n);
  return k();
}