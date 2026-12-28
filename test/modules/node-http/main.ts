import { METHODS, STATUS_CODES } from "node:http";

export function main(): void {
    const methods = METHODS();
    if (methods.count === 0) throw new Error("methods");
    const codes = STATUS_CODES();
    if ((codes.get(uint32(200)) ?? "") !== "OK") throw new Error("status");
}
