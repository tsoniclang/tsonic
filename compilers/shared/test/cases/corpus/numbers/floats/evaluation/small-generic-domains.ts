function halfway<T extends float16 | bfloat16>(x: T): T { return x + 0.0009765625; }
function different<T extends float16 | bfloat16>(x: T, b: boolean): T { return b ? 1.0078125 : x % 1.5; }
export function check(x: float16, y: bfloat16): boolean {
  const xs: float16[] = [x, halfway(x), different(x, false)];
  const ys: bfloat16[] = [y, halfway(y), different(y, true)];
  return xs[1] === 1.0009765625 && ys[1] === 1 && xs[2] === 1 && ys[2] === 1.0078125;
}