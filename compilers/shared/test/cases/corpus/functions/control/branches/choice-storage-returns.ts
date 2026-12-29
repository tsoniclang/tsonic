function f():void{if(true??null??true)return;}
export function run():int32{f();return 1;}