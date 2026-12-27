import { Stats } from "files";
export function run(): boolean {
    const a = new Stats("same");
    const b = a;
    return a === b && a !== new Stats("same");
}