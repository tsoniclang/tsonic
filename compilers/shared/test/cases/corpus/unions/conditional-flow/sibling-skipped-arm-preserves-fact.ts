function reset(x:mut<int32|null>):int32 {
    x = null;
    return 0;
}
function choose(x:mut<int32|null>, flag:boolean):int32 {
    if (x === null) return 0;
    return flag ? reset(x) : x;
}
export function run(input:int32, flag:boolean):int32 {
    let x:int32|null = input;
    return choose(x, flag);
}