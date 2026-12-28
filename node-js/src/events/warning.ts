import { emitWarning as warn } from "process";

export function emitWarning(message: string, name: string): void {
    warn(message, name);
}
