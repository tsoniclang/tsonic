export function line(groups, threads) {
    return space(groups, 1, 1, threads, 1, 1);
}

export function plane(groupsX, groupsY, threadsX, threadsY) {
    return space(groupsX, groupsY, 1, threadsX, threadsY, 1);
}

export function space(groupsX, groupsY, groupsZ, threadsX, threadsY, threadsZ) {
    return {
        groups: {x: groupsX, y: groupsY, z: groupsZ},
        threads: {x: threadsX, y: threadsY, z: threadsZ}
    };
}
