// The command for the shared cases. In the package this file takes the place of backend/command/main.ts.
import { Invented } from "../../command/contract/target";
import { run } from "../../command/run";
import { argv, exit } from "node:process";
import { Mojo } from "./target";

export function main(): void {
    let target = new Invented<Mojo>(new Mojo());
    const code = run(target, argv().slice(2));
    if (code !== 0) {
        exit(code);
    }
}
