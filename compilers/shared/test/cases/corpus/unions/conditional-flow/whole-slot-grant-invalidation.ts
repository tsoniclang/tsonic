function clear(x:mut<int32|null>):boolean {
    x = null;
    return true;
}
function choose(x:mut<int32|null>):int32 {
    if (x !== null && clear(x) && is<int32>(x)) return x;
    return 0;
}
export function run(input:int32):int32 {
    let x:int32|null = input;
    return choose(x);
}