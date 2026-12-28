import { Headers } from "js:fetch";

export function main(): void {
    let headers = new Headers();
    headers.set("X-Test", "a");
    if ((headers.get("x-test") ?? "") !== "a") throw new Error("header");
}
