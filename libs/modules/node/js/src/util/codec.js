import { coded } from "../events/transport.mjs";
import { parseEnv, styleText } from "util";

export function applyStyle(names, text) {
    try {
        return styleText(names, text, { validateStream: false });
    } catch (error) {
        throw coded(error);
    }
}

export function environmentEntries(content) {
    return Object.entries(parseEnv(content)).map(([name, value]) => ({ name, value }));
}
