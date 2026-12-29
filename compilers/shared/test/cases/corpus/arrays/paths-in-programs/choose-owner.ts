class Box {
    n:int32;
    constructor(n:int32){this.n=n;}
}
export function run(flag:boolean):int32 {
    const selected=(flag?new Box(3):null)??new Box(5);
    return selected.n;
}