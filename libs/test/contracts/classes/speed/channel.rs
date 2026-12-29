pub fn sample(n: u32) -> u32 {
    let (tx, rx) = std::sync::mpsc::sync_channel(1);
    let mut sum = 0u32;
    for i in 1..=n {
        tx.send(i).unwrap();
        sum += rx.recv().unwrap();
    }
    sum
}
