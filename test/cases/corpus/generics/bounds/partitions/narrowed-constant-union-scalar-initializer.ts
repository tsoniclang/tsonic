function calc(flag:boolean):int32{
    if(flag){
        const x:int32|null=3;
        if(x!==null){return x+1;}
    } else {
        const x:int32|null=5;
        if(x!==null){return x+1;}
    }
    return -1;
}
export function run(flag:boolean):int32{return calc(flag);}