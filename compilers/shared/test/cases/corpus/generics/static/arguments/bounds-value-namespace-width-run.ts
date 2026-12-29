function width<N extends comptime<uint32>>(): uint32 { { const N=3; N; } return N; }
export function run(flag: boolean): uint32 {
  if (flag) { return width<7>(); }
  return width<2>();
}