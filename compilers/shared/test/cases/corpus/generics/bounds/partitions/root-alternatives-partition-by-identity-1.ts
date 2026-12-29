type Either = int32|boolean|int32;
        function classify(x:int32|boolean|float64):float64{
            if(is<boolean|Either>(x)) return 0;
            return x;
        }export function main(): void {}