type Twice<F extends typefn<1>, T> = F<F<T>>;
class Box<T>{tag:int32;constructor(tag:int32){this.tag=tag;}}
class Pair<A,B>{tag:int32;constructor(tag:int32){this.tag=tag;}}
type WithText<T> = Pair<string,T>;
type Answer = Twice<Box,int32>;
type Named = Twice<WithText,int32>;
export function run(n:int32):int32{
    let ans:Answer = new Box<Box<int32>>(n);
    let pair:Named = new Pair<string,Pair<string,int32>>(n + 1);
    return ans.tag * 10 + pair.tag;
}