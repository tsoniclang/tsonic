interface A{go(x:int32):never;}interface B{go(x:int32|null):boolean;}
function run<T extends A & B>(item:T,value:mut<int32|null>,flag:boolean):void{if(value===null)return;while(flag){item.go(value);value=null;}}
export function main(): void {}