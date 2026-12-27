function gate(item:int32):never{for(;;){}}
function gate(item:int32|null):boolean{return false;}
function run(value:mut<int32|null>,flag:boolean):void{if(value===null)return;while(flag){if(value===null)continue;gate(value);value=null;}}
export function main(): void {}