import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../lib/db";

export function useTransactions() {
  return useLiveQuery(() => db.transactions.orderBy("date").reverse().toArray(), []) ?? [];
}
export function useIncome() {
  return useLiveQuery(async () => (await db.settings.get(1))?.monthlyIncome ?? 0, []) ?? 0;
}
