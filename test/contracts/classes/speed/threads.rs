pub fn sample(n: u32) -> u32 {

    let mut sum = 0u32;
    for i in 1..=n {
        let t = std::thread::spawn(move || i);
        sum += t.join().unwrap();
    }
    sum
}
