pub fn sample(n: u32) -> u32 {

    let mut sum = 0u32;
    for i in 1..=n {
        let pair = Box::new((0u32, i));
        sum += pair.1;
    }
    sum
}
