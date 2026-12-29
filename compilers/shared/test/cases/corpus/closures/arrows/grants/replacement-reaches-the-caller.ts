function touch(value:mut<int32>):void{value+=1;}
export function run():int32{const change:(value:mut<int32>)=>void=value=>{value=2;touch(value);};let x:int32=9;change(x);return x;}