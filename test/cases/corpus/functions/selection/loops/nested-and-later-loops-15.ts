function gate(item:int32):never{for(;;){}}
function gate(item:int32|null):boolean{return false;}
export function use(flag:boolean):void{const f=():void=>{let value:int32|null=1;while(flag){gate(value);value=null;}};f();}
export function main(): void {}