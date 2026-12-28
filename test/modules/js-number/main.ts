import { parseInt, parseFloat, isFinite, isNaN } from "js:number";

export function main(): void {
    if ((parseInt("ff", 16) ?? 0) !== 255 || (parseFloat("1.5") ?? 0.0) !== 1.5) throw new Error("parse");
    if (isNaN(1.0) || !isFinite(1.0)) throw new Error("number");
}
