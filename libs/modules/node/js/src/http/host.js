import { Agent as NodeAgent } from "http";
import { coded } from "./base-native.mjs";

export function createAgent(options) {
    const nativeOptions = {};
    for (const [key, value] of Object.entries(options)) {
        if (value !== null) {
            nativeOptions[key] = value;
        }
    }
    try {
        return new NodeAgent(nativeOptions);
    } catch (error) {
        throw coded(error);
    }
}
