interface Width<N extends comptime<uint32>> {
    length(): uint32;
}

function size<T extends Width<size<T>>>(): uint32 {
    return 5;
}

class Five implements Width<5> {
    length(): uint32 { return 5; }
}

export function run(): uint32 {
    return size<Five>();
}
