import { availableParallelism, EOL, devNull, endianness } from "node:os";

export function main(): void {
    if (availableParallelism() < 1) throw new Error("cpus");
    if (EOL() !== "\n" || devNull() !== "/dev/null" || endianness() !== "LE") throw new Error("os");
}
