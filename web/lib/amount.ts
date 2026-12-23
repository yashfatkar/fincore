export const validAmount = (a: string) => /^\d{1,7}(\.\d{1,2})?$/.test(a) && Number(a) > 0;
