function choose(op:(b:boolean)=>boolean):boolean{return op(true);}function choose(op:(i:int32)=>int32):int32{return op(1);}
            export function run():int32 {
                return choose(input=>{while(true){return choose(input=>input+int32(1));}});
            }export function main(): void {}