function accept<T>(fn:((x:T)=>T)|undefined):void{}
        function run():void {
            accept((x:int8)=>x);
            accept((x:int8):int8=>x);
            accept<int8>(x=>x);
        }export function main(): void {}