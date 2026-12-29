function advance(value:int32):void{}type Update<T>=(value:mut<T>)=>void;
    class Visit<T>{
        constructor(run:Update<T>,value:mut<T>){run(value);}
    }export function main():void{let x:int32=1;new Visit<int32>(advance,x);}