import { Date } from "js:date";
import { console } from "js:console";

export function main(): void {
    const created = new Date(2024, 2, 5, 6, 7, 8);
    if (created.getFullYear() !== 2024 || created.getMonth() !== 2 || created.getDate() !== 5) {
        throw new Error("six-argument constructor date");
    }
    if (created.getHours() !== 6 || created.getMinutes() !== 7 || created.getSeconds() !== 8 || created.getMilliseconds() !== 0) {
        throw new Error("six-argument constructor time");
    }

    const now = Date.now();
    if (now <= 0) throw new Error("Date.now() non-positive");
    if (now > 8_640_000_000_000_000) throw new Error("Date.now() out of range");
    if (new Date(now).getTime() !== now) throw new Error("Date.now() round-trip");

    console.log("date overloads ok");
}
