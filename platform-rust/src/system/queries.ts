import { ImplicitlyCopyable } from "lang:capabilities";

export class ReadCapacity implements ImplicitlyCopyable {}
export class ReadBootTime implements ImplicitlyCopyable {}
export class ReadLoad implements ImplicitlyCopyable {}
export type MachineQuery = ReadCapacity | ReadBootTime | ReadLoad;
