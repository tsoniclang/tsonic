function increment(x:mut<int32>):void{x+=1;}
    function reset(x:mut<int32|null>):void{x=null;}
    function update(x:mut<int32|null>):int32{
        if(x!==null){increment((x));reset(x);return x;}
        return 1;
    }export function main(): void {}