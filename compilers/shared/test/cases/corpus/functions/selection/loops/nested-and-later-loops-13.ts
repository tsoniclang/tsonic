interface S<V,W>{put(x:V,out:mut<W>):void;}
function run<T extends S<int32,int32|null> & S<int32|null,int32>>(item:T,value:mut<int32|null>,flag:boolean):void{if(value===null)return;while(flag){const old=value;if(value===null)value=1;item.put(old,value);}}
export function main(): void {}