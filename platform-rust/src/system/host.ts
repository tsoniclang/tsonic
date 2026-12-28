import { OS } from "std::env::consts";

export function linux(): boolean { return OS === "linux"; }
