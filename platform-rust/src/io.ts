import { File } from "std::fs";

export declare class Endpoint implements ImplicitlyCopyable {
    constructor(file: owned<File>);
    acquire(): Lease;
}

export declare class Lease {
    file(): borrow<File, this>;
    descriptor(): int32;
}

export declare function standard(fd: int32): Endpoint;
export declare function close(port: Endpoint): void;
export declare function ready(port: Endpoint, writing: boolean): Task<void>;
export declare function reference(port: Endpoint, enabled: boolean): void;
