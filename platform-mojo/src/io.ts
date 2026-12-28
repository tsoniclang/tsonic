export declare class Endpoint implements ImplicitlyCopyable {}

export declare function ready(port: Endpoint, writing: boolean): Task<void>;
export declare function reference(port: Endpoint, enabled: boolean): void;

export declare function standard(fd: int32): Endpoint;
export declare function close(port: Endpoint): void;

export { read, write, waitReady } from "service:io";
