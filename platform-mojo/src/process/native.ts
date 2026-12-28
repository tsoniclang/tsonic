import { isatty } from "std.os";
import { terminal as hostTerminal, type Terminal } from "service:process/native";
export type { Terminal } from "service:process/native";

export function terminal(fd: int32): Terminal | null {
    if (fd < 0 || !isatty(int64(fd))) return null;
    return hostTerminal(fd);
}

export { rawMode } from "service:process/native";
