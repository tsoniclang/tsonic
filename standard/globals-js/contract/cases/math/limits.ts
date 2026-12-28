// Owns the math cases for min and max at their limits.
import { Math } from "js:globals";
import { console } from "js:globals";

export function main(): void {
    const inf = 1.0 / 0.0;
    const negInf = -1.0 / 0.0;
    console.log(`min(-inf, 5) is -inf: ${Math.min(negInf, 5.0) === negInf}`);
    console.log(`max(inf, 5) is inf: ${Math.max(inf, 5.0) === inf}`);
    console.log(`min(inf, 5) is 5: ${Math.min(inf, 5.0) === 5.0}`);
    console.log(`max(-inf, 5) is 5: ${Math.max(negInf, 5.0) === 5.0}`);
    console.log(`min(1e308, -1e308) is -1e308: ${Math.min(1e308, -1e308) === -1e308}`);
    console.log(`max(1e308, -1e308) is 1e308: ${Math.max(1e308, -1e308) === 1e308}`);
    console.log(`min(1e308, 1e307) is 1e307: ${Math.min(1e308, 1e307) === 1e307}`);
}
