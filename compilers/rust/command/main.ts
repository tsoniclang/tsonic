// The program `tsonic-rust`.
import { run } from "@command/run";
import { argv, exit } from "node:process";
import { Rust } from "./target";

export function main(): void {
    let target = new Rust(null);
    const code = run(target, argv().slice(2));
    if (code !== 0) {
        exit(code);
    }
}
