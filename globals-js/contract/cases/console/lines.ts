// Owns the console output case.
import { console } from "js:globals";

export function main(): void {
    console.log("text: hello world");
    console.log("empty:");
    console.log("");
    console.log("line feed: first\nsecond");
    console.log("unicode: café 😃 日本語");
    console.error("error: hidden");
    console.log("order: one");
    console.log("order: two");
    console.log("order: three");
}
