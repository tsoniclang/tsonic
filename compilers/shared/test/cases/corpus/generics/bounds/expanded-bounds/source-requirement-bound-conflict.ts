interface Source<out U> { next(): U; }

type Bad<T extends Source<int32> & Source<string>> = T;
