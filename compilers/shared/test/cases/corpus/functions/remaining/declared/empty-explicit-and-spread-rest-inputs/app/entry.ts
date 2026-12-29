import { join } from "native";
export function run(paths: string[]): string {
    return `[${join()}][${join("a", "b")}][${join(...paths)}]`;
}