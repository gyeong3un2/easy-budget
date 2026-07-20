export interface ParseResult {
  amount: number | null;
  description: string;
}

export function parseExpense(input: string): ParseResult {
  const text = input.trim();
  let amount: number | null = null;
  let matched = "";

  const manCheon = text.match(/(\d+(?:\.\d+)?)만(?:(\d+)천)?/);
  const cheonOnly = text.match(/(\d+(?:\.\d+)?)천/);
  const plain = text.match(/\d[\d,]*/);

  if (manCheon) {
    matched = manCheon[0];
    const man = parseFloat(manCheon[1]) * 10000;
    const cheon = manCheon[2] ? parseInt(manCheon[2], 10) * 1000 : 0;
    amount = Math.round(man + cheon);
  } else if (cheonOnly) {
    matched = cheonOnly[0];
    amount = Math.round(parseFloat(cheonOnly[1]) * 1000);
  } else if (plain) {
    matched = plain[0];
    amount = parseInt(plain[0].replace(/,/g, ""), 10);
  }

  const description = text.replace(matched, "").trim();
  return { amount, description };
}
