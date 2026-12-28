// The selected writer owns the list representation and the closed fixed extent.
export declare function listMemory<T extends Plain>(count: uint32): T[];
export declare function arrayMemory<T extends Plain, N extends comptime<uint32>>(): T[N];
