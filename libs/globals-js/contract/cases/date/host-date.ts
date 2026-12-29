import { Date } from "js:date";
import { console } from "js:console";

export function main(): void {
    const epoch = new Date(0);
    const offset = epoch.getTimezoneOffset();
    const shifted = new Date(-int64(offset) * 60000);
    if (epoch.getFullYear() !== shifted.getUTCFullYear() || epoch.getMonth() !== shifted.getUTCMonth()) throw new Error("year");
    if (epoch.getDay() !== shifted.getUTCDay() || epoch.getDate() !== shifted.getUTCDate()) throw new Error("day");
    if (epoch.getHours() !== shifted.getUTCHours() || epoch.getMinutes() !== shifted.getUTCMinutes()) throw new Error("clock");
    if (epoch.getSeconds() !== 0 || epoch.getMilliseconds() !== 0) throw new Error("fractions");
    if (epoch.toUTCString() !== "Thu, 01 Jan 1970 00:00:00 GMT") throw new Error("string");
    console.log("local date ok");
}
