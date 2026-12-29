import { join } from "common:text";
function f(): string { const a: string[] = ["a"]; return a.join("---"); } export const x: string = f();