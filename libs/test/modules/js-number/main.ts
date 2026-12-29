import { isFinite, isNaN, parseFloat, parseInt } from "js:number";

export function main(): void {
    if ((parseInt("ff", 16) ?? 0) !== 255 || (parseFloat("1.5") ?? 0.0) !== 1.5) {
        throw new Error("parse");
    }
    if (isNaN(1.0) || !isFinite(1.0)) {
        throw new Error("number");
    }
}

// The checker validates these calls without executing host operations.

function checkIsFinite(value: float64): void {
    isFinite(value);
}
function checkIsNaN(value: float64): void {
    isNaN(value);
}
function checkParseFloat(text: string): void {
    parseFloat(text);
}
function checkParseInt(text: string): void {
    parseInt(text);
}
