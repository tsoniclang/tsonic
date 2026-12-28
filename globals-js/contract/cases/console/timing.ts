import { console } from "js:globals";

export function main(): void {
    console.time();
    console.timeLog();
    console.timeEnd();
    console.time("watch");
    console.timeLog("watch");
    console.timeEnd("watch");
    console.trace("end", "here");
    console.trace();
}
