import { Copy } from "lang:capabilities";

export class ReadCapacity implements Copy {}
export class ReadBootTime implements Copy {}
export class ReadLoad implements Copy {}
export type MachineQuery = ReadCapacity | ReadBootTime | ReadLoad;
