import { Conn } from "lib";
export function run(): void { const c = new Conn(); c.go(); move(c).close(); }