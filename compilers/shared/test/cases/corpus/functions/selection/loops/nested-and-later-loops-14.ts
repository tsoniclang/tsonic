function change(item:mut<int32|null>,by:int32):void{item=null;}function change(item:int32|null,by:int32|null):void{}
function run(value:mut<int32|null>,other:mut<int32|null>,flag:boolean):void{if(value===null)return;while(flag){const old=value;change(other,old);if(other===null)value=null;}}
export function main(): void {}