import { unsafe } from "lang:unsafe";
import { isatty } from "std.os";
import { terminal as hostTerminal, type Terminal } from "service:process/native";
export { terminalState, updateRawMode } from "service:process/native";
export type { Terminal, TerminalState } from "service:process/native";

export function terminal(fd: int32): Terminal | null {
    if (fd < 0 || !unsafe(() => isatty(int64(fd)))) {
        return null;
    }
    return hostTerminal(fd);
}
