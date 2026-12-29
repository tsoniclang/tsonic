import { cast, open, Port } from "files";
export function f(): Port { return unsafe(() => new Port(unsafe(() => open()))); }