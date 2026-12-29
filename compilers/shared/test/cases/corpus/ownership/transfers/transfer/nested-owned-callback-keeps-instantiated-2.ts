function take(value:owned<int32>):void{}
        function observeRead(value:int32):void{}
        function observeMut(value:mut<int32>):void{}
        function send<T>(consume:(value:owned<T>)=>void,input:owned<T>):void{consume(move(input));}export function main():void{send<int32>(observeRead,3);}