import { Endpoint } from "service:io";

export { Endpoint, Lease, standard, close, read, write, waitReady } from "service:io";

export declare function ready(port: Endpoint, writing: boolean): Task<void>;
export declare function reference(port: Endpoint, enabled: boolean): void;
