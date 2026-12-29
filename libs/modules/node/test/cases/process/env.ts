import { environment, stdout } from "node:process";

export function main(): void {
    stdout().write(`[${environment().get("toString") ?? "null"}]\n`);
    stdout().write(`[${environment().get("TSONIC_CASE_NOT_SET") ?? "null"}]\n`);
}
