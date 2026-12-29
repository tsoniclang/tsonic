// serde 1 with derive, serde_json 1
use serde::{Deserialize, Serialize};
use std::{fs, time::Instant};

#[derive(Deserialize, Serialize)]
struct Item {
    id: u32,
    name: String,
}

fn check(item: &Item) -> usize {
    assert_eq!(item.id, 1234);
    assert_eq!(item.name, "sapphires");
    item.id as usize
}

pub fn bench(name: &str) -> (u128, usize) {
    let document = fs::read_to_string("list.json").unwrap();
    let text = r#"{"id":1234,"name":"sapphires"}"#;
    let item: Item = serde_json::from_str(text).unwrap();
    let list: Vec<Item> = serde_json::from_str(&document).unwrap();
    let mut total = 0;
    let start = Instant::now();
    match name {
        "parseClass" => {
            for _ in 0..20000 {
                total += check(&serde_json::from_str(text).unwrap());
            }
        }
        "writeClass" => {
            for _ in 0..20000 {
                let value = serde_json::to_string(&item).unwrap();
                assert_eq!(value, text);
                total += value.len();
            }
        }
        "parseList" => {
            for _ in 0..256 {
                let values: Vec<Item> = serde_json::from_str(&document).unwrap();
                assert_eq!(values.len(), 128);
                for value in &values {
                    total += check(value);
                }
            }
        }
        "writeList" => {
            for _ in 0..256 {
                let value = serde_json::to_string(&list).unwrap();
                assert_eq!(value, document);
                total += value.len();
            }
        }
        _ => panic!("unknown JSON case"),
    }
    (start.elapsed().as_nanos(), total)
}
