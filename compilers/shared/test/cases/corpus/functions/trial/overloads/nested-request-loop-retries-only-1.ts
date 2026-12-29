function choose(op:(i:int32)=>int32):int32{return op(1);}function choose(op:(b:boolean)=>boolean):boolean{return op(true);}
            export function run():int32 {
                return choose(input=>{while(true){return choose(input=>input+int32(1));}});
            }export function main(): void {}