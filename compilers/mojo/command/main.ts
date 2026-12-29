// The program `tsonic-mojo`.
import { run } from "@command/run";
import { argv, exit } from "node:process";
import { Mojo } from "./target";

export function main(): void {
    let target = new Mojo();
    const code = run(target, argv().slice(2));
    if (code !== 0) {
        exit(code);
    }
}
