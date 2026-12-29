const wide: float64 = -0;
const narrow: float32 = -0;
function same(value: float64): float64 { return value; }
export function values(): float64[] { return [1 / wide, 1 / float64(narrow), 1 / same(wide), 1 / (0 * -1.5), 1 / -same(0)]; }
export function texts(): string { return `${wide} ${narrow} ${-same(0)}`; }
export function equal(): boolean { return wide === 0 && narrow === 0; }
export function elements(): float64 { const list: float64[] = [wide]; let row = new float64[2](); row[1] = list[0]; return 1 / row[1]; }