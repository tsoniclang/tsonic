import { executor, slot } from "../threads";
import { stack } from "platform:diagnostics";
import { ConsoleState } from "./state";

function create(): ConsoleState {
    return new ConsoleState();
}

export function defaultState(): ConsoleState {
    const state = slot<ConsoleState>(executor, create);
    return state.value.clone();
}

export function traceText(message: string | null): string {
    const heading = message === null ? "Trace" : "Trace: " + message;
    const display = stack();
    return display === "" ? heading : heading + "\n" + display;
}
