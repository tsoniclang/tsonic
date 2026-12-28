function checkRange(values:Slice<uint32>):void {
    if (values.count!==2 || values[0]!==4 || values[1]!==7) throw new Error("view");
}
function emptyPop(list:mut<(uint32 | null)[]>):void {
    try { list.remove(list.count-1); } catch (e) { return; }
    throw new Error("empty");
}
export function main():void {
    let list:(uint32|null)[]=[];
    if (list.count!==0) throw new Error("new");
    list.reserve(32);
    list.add(null);
    list.add(7);
    list.reserve(128);
    if (list.count!==2 || list[0]!==null || (list[1] ?? 0)!==7) throw new Error("reserve");
    const n=list.remove(list.count-1);
    if((n ?? 0)!==7 || list.remove(0)!==null) throw new Error("pop");
    emptyPop(list);
    if(list.count!==0) throw new Error("pop changed");
    let values:uint32[]=[3,4,7];
    checkRange(values.slice(1,3));
    let invalid:uint32=0;
    try { const a=values.slice(2,1).count; } catch (e) { invalid+=1; }
    try { const b=values.slice(1,4).count; } catch (e) { invalid+=1; }
    if(invalid!==2) throw new Error("range");
    let item = new Shared<uint32>(19);
    const old = replace(item,new Shared<uint32>(23));
    if(old.value!==19 || item.value!==23) throw new Error("replace");
    let owners:Shared<uint32>[]=[];
    owners.add(move(item));
    const back=owners.remove(0);
    if(back.value!==23 || owners.count!==0) throw new Error("owner");
}
