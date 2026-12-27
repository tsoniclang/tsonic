import { same } from "files";
export function run(): string { return same<boolean>(true) ? same<string>("ok") : "wrong"; }