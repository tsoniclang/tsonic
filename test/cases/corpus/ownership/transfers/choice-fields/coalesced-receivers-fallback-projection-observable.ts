class Item { value: int32; other: int32; constructor(value: int32, other: int32) { this.value = value; this.other = other; } }
function take(input:int32,writer:mut<int32>):int32{return input*10+writer;}
function use(value:owned<Item|null>,fallback:owned<Item>):int32{return take((value??fallback).value,fallback.value);}
export function run(flag:boolean,n:int32):int32{
    let value:Item|null=null;
    if(flag)value=new Item(n,n+1);
    let fallback=new Item(n+10,n+11);
    return use(move(value),move(fallback));
}