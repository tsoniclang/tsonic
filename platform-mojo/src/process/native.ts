import { unsafe } from "lang:unsafe";
import { isatty } from "std.os";
import { slot, executor } from "../loop";
import { terminal as hostTerminal, terminalState, updateRawMode, type Terminal, type TerminalState } from "service:process/native";
export type { Terminal } from "service:process/native";

export function terminal(fd: int32): Terminal | null {
    if (fd < 0 || !unsafe(() => isatty(int64(fd)))) return null;
    return hostTerminal(fd);
}

export function rawMode(enabled: boolean | null): boolean {
    const state = slot<TerminalState>(executor, terminalState);
    return updateRawMode(state.value, enabled);
}
