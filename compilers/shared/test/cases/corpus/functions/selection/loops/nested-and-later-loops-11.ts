function gate(item:int32):never{for(;;){}}
function gate(item:int32|null):boolean{return false;}
function run(value:mut<int32|null>,other:mut<int32|null>,flag:boolean):void{if(value===null||other===null)return;while(flag){gate(value);value=null;}while(flag){gate(other);other=null;}}
export function main(): void {}