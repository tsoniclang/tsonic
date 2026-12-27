function increment(x:mut<int32|string>):void{x=1;}
    function reset(x:mut<int32|string|null>):void{x=null;}
    function update(x:mut<int32|string|null>):int32|string{
        if(x!==null){increment((x));reset(x);return 0;}
        return 1;
    }export function main(): void {}