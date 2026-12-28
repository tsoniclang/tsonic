import { arch, pid, cwd } from "node:process";

export function main(): void {
    if ((arch() !== "x64" && arch() !== "arm64") || pid() <= 0 || cwd().isEmpty) throw new Error("process");
}
