use tsonic_memory::index::{arrayMemory, listMemory};
struct Pair(u16, [u8; 2]);
fn main() {
    // Each type permits all-zero storage without release. The deliberately
    // oversized reservation fails the layout check before any heap request.
    unsafe {
        assert!(listMemory::<u8>(0, 1).unwrap().is_empty());
        assert!(arrayMemory::<u32, 0>(0, 0).is_empty());
        assert_eq!(listMemory::<()>(17, 0).unwrap().len(), 17);
        let mut list = listMemory::<Pair>(2, 0).unwrap();
        list[0] = Pair(1, [2, 3]);
        list[1] = Pair(4, [5, 6]);
        assert_eq!(list[0].0 + u16::from(list[1].1[0]), 6);
        let mut fixed = arrayMemory::<u8, 2>(2, 1);
        fixed[0] = 7;
        fixed[1] = 8;
        assert_eq!(fixed, [7, 8]);
        assert!(listMemory::<[u8; 1usize << 32]>(u32::MAX, 0).is_err());
    }
}
