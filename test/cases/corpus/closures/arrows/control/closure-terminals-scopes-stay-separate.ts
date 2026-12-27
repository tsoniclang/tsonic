function take(action:() => void):void{}
    function run(flag:boolean):void{
        take(() => {
            for(let step:uint32=0;step<2;step+=1){
                if(step>0)return;
            }
            {return;}
        });
        {if(flag)return;}
        {false;}
    }export function main(): void {}