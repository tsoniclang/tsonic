function gate(item:int32):never{for(;;){}}
function gate(item:int32|null):boolean{return false;}
function risk():void{throw new Error("a");}
function run(value:mut<int32|null>,flag:boolean):void{if(value===null)return;while(flag){try{gate(value);risk();}catch(e){value=null;}}}
export function main(): void {}