export declare class Endpoint implements ImplicitlyCopyable {}

export declare function ready(port: Endpoint, writing: boolean): Task<void>;
export declare function reference(port: Endpoint, enabled: boolean): void;
