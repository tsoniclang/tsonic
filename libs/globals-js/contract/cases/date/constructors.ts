import { startsWith } from "common:text";
import { Date } from "js:date";
import { console } from "js:console";
export function main(): void {
    const now = new Date();
    if (now.getTime() < 0) throw new Error("clock");
    const literal = new Date(99, 0, 1, 12);
    if (literal.getFullYear() !== 99) throw new Error("year");
    const leap = new Date(0, 1, 29, 12);
    if (leap.getMonth() !== 1 || leap.getDate() !== 29) throw new Error("leap");
    const next = new Date(2023, 12, 2, 1, 2, 3, 4);
    if (next.getFullYear() !== 2024 || next.getMonth() !== 0 || next.getDate() !== 2) throw new Error("day");
    if (next.getHours() !== 1 || next.getMinutes() !== 2 || next.getSeconds() !== 3 || next.getMilliseconds() !== 4) throw new Error("time");
    try { new Date(2147483647, 0); }
    catch (error) { if (error.message.startsWith("ERR_OUT_OF_RANGE:")) console.log("out of range"); }
}
