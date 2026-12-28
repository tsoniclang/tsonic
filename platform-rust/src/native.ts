import { Command } from "std::process";

export declare class Previous {}

export declare function install(n: int32, fd: int32): Previous;
export declare function restore(n: int32, old: Previous): void;
export declare function prepare(command: mut<Command>, source: int32, detached: boolean): void;
