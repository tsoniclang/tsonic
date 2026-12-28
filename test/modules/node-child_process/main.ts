import { execFileSync } from "node:child_process";

export function main(): void {
    const args: string[] = ["ok"];
    const result = execFileSync("/usr/bin/printf", args.slice(0));
    if (result.stdout !== "ok" || result.stderr !== "") throw new Error("child");
}
