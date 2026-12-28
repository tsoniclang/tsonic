import type { NativePool } from "../network/pool";
import type { NativeSocket } from "../network/socket";

export declare class NativeAgent implements ImplicitlyCopyable {
    private constructor();
}

export declare function newAgent(free: uint32, total: uint32, timeout: uint32, newest: boolean): NativeAgent;
export declare function globalPool(secure: boolean): NativeAgent;
export declare function idlePool(agent: NativeAgent): NativePool;
export declare function generation(agent: NativeAgent): uint64;
export declare function track(agent: NativeAgent, socket: NativeSocket): void;
export declare function untrack(agent: NativeAgent, socket: NativeSocket): void;
export declare function destroy(agent: NativeAgent): void;
