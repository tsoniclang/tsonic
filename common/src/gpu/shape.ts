import { ImplicitlyCopyable, Plain } from "lang:capabilities";

export class Triple implements Plain, ImplicitlyCopyable {
    readonly x: uint32;
    readonly y: uint32;
    readonly z: uint32;

    constructor(x: uint32, y: uint32, z: uint32) {
        this.x = x;
        this.y = y;
        this.z = z;
    }
}

export class Grid implements Plain, ImplicitlyCopyable {
    readonly groups: Triple;
    readonly threads: Triple;

    constructor(groups: Triple, threads: Triple) {
        this.groups = groups;
        this.threads = threads;
    }
}

export function line(groups: uint32, threads: uint32): Grid {
    return space(groups, 1, 1, threads, 1, 1);
}

export function plane(groupsX: uint32, groupsY: uint32, threadsX: uint32, threadsY: uint32): Grid {
    return space(groupsX, groupsY, 1, threadsX, threadsY, 1);
}

export function space(
    groupsX: uint32, groupsY: uint32, groupsZ: uint32,
    threadsX: uint32, threadsY: uint32, threadsZ: uint32
): Grid {
    return new Grid(new Triple(groupsX, groupsY, groupsZ), new Triple(threadsX, threadsY, threadsZ));
}
