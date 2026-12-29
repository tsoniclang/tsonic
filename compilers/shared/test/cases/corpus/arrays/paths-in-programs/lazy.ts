function maybe(n:mut<int32>,present:boolean):int32|null {
    n+=1;
    return present ? 7 : null;
}
function fallback(n:mut<int32>):int32 { n+=2; return 4; }
export function run(flag:boolean):int32 {
    let n=0;
    const value=maybe(n,flag) ?? fallback(n);
    return value*10+n;
}