// The command with the invented target of its cases.
import { Invented } from "@command/contract/target";
import { run } from "@command/run";
import { argv, exit } from "node:process";
import { JavaScript } from "../../command/target";

export function main(): void {
    let target = new Invented<JavaScript>(new JavaScript());
    const code = run(target, argv().slice(2));
    if (code !== 0) {
        exit(code);
    }
}
