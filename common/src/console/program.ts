import { slot } from "platform:loop";
import { stack } from "platform:diagnostics";
import { ConsoleState } from "./state";

function create(): ConsoleState { return new ConsoleState(); }

export function defaultState(): ConsoleState {
    const state = slot<ConsoleState>(create);
    return copy(state.value);
}

export function traceText(message: string | null): string {
    const heading = message === null ? "Trace" : "Trace: " + message;
    let lines: string[] = [heading];
    const frames = stack();
    for (const frame of frames) lines.add("    at " + frame);
    return lines.join("\n");
}
