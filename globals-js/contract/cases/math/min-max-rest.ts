import { Math } from "js:math";
import { console } from "js:console";

function check(...values: Slice<float64>): void {
    if (Math.min(...values) !== 1.0 || Math.max(...values) !== 2.0) throw new Error("bounds");
    if (Math.hypot(...values) !== 3.0) throw new Error("length");
}

export function main(): void {
    const infinity = 1.0 / 0.0;
    if (Math.min() !== infinity || Math.max() !== -infinity || Math.hypot() !== 0.0) throw new Error("empty");
    if (Math.hypot(-4.0) !== 4.0 || Math.min(-3.0) !== -3.0 || Math.max(5.0) !== 5.0) throw new Error("one");
    check(1.0, 2.0, 2.0);
    const all: float64[] = [-9.0, 1.0, 2.0, 2.0, 9.0];
    check(...all.slice(1, 4));
    if (Math.min(...all.slice(2, 2)) !== infinity) throw new Error("empty slice");
    const scale = Math.pow(2.0, 700.0);
    if (Math.hypot(3.0 * scale, 4.0 * scale, 0.0) !== 5.0 * scale) throw new Error("overflow");
    if (Math.hypot(Math.sqrt(-1.0), 1.0, infinity) !== infinity) throw new Error("infinity");
    let many: float64[] = [-3.0];
    for (let i = 0; i < 150000; i += 1) many.push(0.0);
    many.push(4.0);
    if (Math.min(...many) !== -3.0 || Math.max(...many) !== 4.0 || Math.hypot(...many) !== 5.0) throw new Error("large");
    console.log("variadic math ok");
}
