function run(flag:boolean):void{
        for(let i:int32=0;i<4;i+=1){
            while(flag){if(i===2)break;continue;}
            if(flag)continue;
            if(i===1)break;
            return;
        }
    }export function main(): void {}