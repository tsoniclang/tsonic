import { Owner, eventOwner } from "./registry";

declare function reportWarning(
    owner: Owner, message: owned<string>, name: owned<string>, code: owned<string | null>, detail: owned<string | null>
): void;

export function queueWarning(message: string, name: string, code: string | null, detail: string | null): void {
    reportWarning(eventOwner(), copy(message), copy(name), copy(code), copy(detail));
}

export function emitWarning(message: string, name: string): void {
    queueWarning(message, name, null, null);
}
