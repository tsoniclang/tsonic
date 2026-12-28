import { env, stdout } from "node:process";

export function main(): void {
    stdout().write(`[${env("toString") ?? "null"}]\n`);
    stdout().write(`[${env("TSONIC_CASE_NOT_SET") ?? "null"}]\n`);
}
