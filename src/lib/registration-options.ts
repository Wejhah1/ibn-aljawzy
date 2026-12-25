export const MEMORIZED = ["قصار السور", "جزء عمّ", "من جزأين إلى خمسة", "أكثر من خمسة أجزاء"] as const;
export const SEATS = [5, 10, 15, 20] as const;
export const CLOSE = [["ثلاثة أيام", 3], ["أسبوع", 7], ["أسبوعين", 14], ["شهر", 30]] as const;
export const AGES = Array.from({ length: 15 }, (_, k) => k + 5);
