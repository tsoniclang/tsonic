function calculate<F extends typefn<[Add & Multiply & Copy]>, T extends Add & Multiply & Copy>(a: F<T>, b: F<T>): origins<F<T>, a | b> { return a + b; }
