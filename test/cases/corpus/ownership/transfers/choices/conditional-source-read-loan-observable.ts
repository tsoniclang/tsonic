class Token{tag:int32;constructor(tag:int32){this.tag=tag;}}
function pair(first:Token,second:Token):int32{return first.tag*10+second.tag;}
function use(n:int32):int32{
    let left=new Token(n);
    let right=new Token(n+100);
    return pair(false?left:right,move(left));
}
export function run(n:int32):int32{return use(n);}