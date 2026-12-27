class Item { value: int32; other: int32; constructor(value: int32, other: int32) { this.value = value; this.other = other; } }
function pair(first:int32,second:int32):int32{return first*10+second;}
function use(flag:boolean,n:int32):int32{
    let left=new Item(n,n+5);
    let right=new Item(n+100,n+101);
    let r:int32=pair((flag?left:right).value,move(left.other));
    left.other=n+9;
    return r+left.other;
}
export function run(flag:boolean,n:int32):int32{return use(flag,n);}