function sum<A extends comptime<uint32>, B extends comptime<uint32>>(): uint32 {
    return A + B;
}

interface Width<N extends comptime<uint32>> {
    length(): uint32;
}

class Five implements Width<5> {
    length(): uint32 { return 5; }
}

function measured<A extends comptime<uint32>, X extends Width<sum<A, 2>>>(x: X): uint32 {
    return x.length();
}

export function run(): uint32 {
    return measured<3, Five>(new Five());
}
