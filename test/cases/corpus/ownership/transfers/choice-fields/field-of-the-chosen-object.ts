class Item{value:int32;constructor(value:int32){this.value=value;}}
function accept(value:owned<int32>):int32{value+=10;return value;}
export function run(flag:boolean):int32{let left=new Item(1);let right=new Item(3);const got=accept((flag?left:right).value);return got*100+left.value*10+right.value;}