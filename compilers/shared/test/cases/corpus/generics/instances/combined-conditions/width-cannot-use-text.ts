function label<A extends comptime<uint32>>(): string {
    return "5";
}

interface Width<N extends comptime<uint32>> {
    length(): uint32;
}

function bad<A extends comptime<uint32>, X extends Width<label<A>>>(x: X): uint32 {
    return x.length();
}

class Five implements Width<5> {
    length(): uint32 { return 5; }
}

export function run(): uint32 {
    return bad<3, Five>(new Five());
}
