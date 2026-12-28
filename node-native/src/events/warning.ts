import { reportWarning } from "platform:events/warning";
import { eventOwner } from "./registry";

export function queueWarning(message: string, name: string, code: string | null, detail: string | null): void {
    reportWarning(eventOwner(), copy(message), copy(name), copy(code), copy(detail));
}

export function emitWarning(message: string, name: string): void {
    queueWarning(message, name, null, null);
}
