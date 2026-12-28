import { isatty } from "node:tty";

export function main(): void {
    if (isatty(-1)) throw new Error("invalid fd");
}
