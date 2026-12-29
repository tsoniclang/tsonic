// The program `tsonic-csharp`.
import { run } from "@command/run";
import { argv, exit } from "node:process";
import { CSharp } from "./target";

export function main(): void {
    let target = new CSharp();
    const code = run(target, argv().slice(2));
    if (code !== 0) {
        exit(code);
    }
}
