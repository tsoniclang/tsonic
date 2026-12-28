function check(a:string,b:string):void {
    if (a===b || a!==("a"+"😀"+"é")) throw new Error("equal");
    const first=a.start.next() ?? a.end;
    const second=first.next() ?? a.end;
    if (a.end.code!==null || a.end.next()!==null || (first.code ?? 0)!==128512 || a.slice(first,second)!=="😀") throw new Error("step");
    if (a.slice(second,a.end)!=="é") throw new Error("normalization");
    let invalid:uint32=0;
    try { const x=a.slice(second,first); } catch (e) {invalid+=1;}
    try { const y=a.slice(b.start,first); } catch (e) {invalid+=1;}
    if (invalid!==2) throw new Error("invalid");
}
export function main():void { check("a😀é","a😀é"); }
