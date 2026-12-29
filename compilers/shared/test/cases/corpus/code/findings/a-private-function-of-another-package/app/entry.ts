import { print } from "yaml";
export function run(): string { return print<int32>(1); }