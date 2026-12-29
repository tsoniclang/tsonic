// The program `tsonic-js`.
import { run } from "@command/run";
import { argv, exit } from "node:process";
import { JavaScript } from "./target";

export function main(): void {
    let target = new JavaScript();
    const code = run(target, argv().slice(2));
    if (code !== 0) {
        exit(code);
    }
}
