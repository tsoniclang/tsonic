function accept(callback:(value:int32)=>int32):void{}
        function pick(flag:boolean,first:(value:int32)=>int32):void {
            accept(flag ? (first) : other => other);
        }
        export function main():void{}