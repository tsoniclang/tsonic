export declare class Triple implements ImplicitlyCopyable {
    readonly x: uint32;
    readonly y: uint32;
    readonly z: uint32;
}

export declare class Grid implements ImplicitlyCopyable {
    readonly groups: Triple;
    readonly threads: Triple;
}

export declare function line(groups: uint32, threads: uint32): Grid;
export declare function plane(groupsX: uint32, groupsY: uint32, threadsX: uint32, threadsY: uint32): Grid;
export declare function space(
    groupsX: uint32, groupsY: uint32, groupsZ: uint32,
    threadsX: uint32, threadsY: uint32, threadsZ: uint32
): Grid;
