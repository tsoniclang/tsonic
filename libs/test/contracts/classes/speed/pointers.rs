pub fn sample(n: u32) -> u32 {

    let mut sum = 0u32;
    for i in 1..=n {
        let p = Box::into_raw(Box::new(i));
        // Exclusively owned until reconstructed here.
        sum += unsafe { *Box::from_raw(p) };
    }
    sum
}
