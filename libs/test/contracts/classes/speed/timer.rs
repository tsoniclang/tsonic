pub fn sample(n: u32) -> u32 {

    let mut sum = 0u32;
    for i in 1..=n {
        std::thread::sleep(std::time::Duration::from_millis(1));
        sum += i;
    }
    sum
}
