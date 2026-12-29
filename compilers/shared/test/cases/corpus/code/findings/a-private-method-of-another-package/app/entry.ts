import { Printer } from "yaml";
export function run(): string { const printer = new Printer<boolean>(); return printer.print(1); }