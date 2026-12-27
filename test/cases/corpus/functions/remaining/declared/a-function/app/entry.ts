import { join, under, Log } from "native";
export function f(l: string[]): string { return `${join("a", "b")}${join()}${join(...l)}${under("a")}${under("a", "b")}${under("a", ...l)}`; }