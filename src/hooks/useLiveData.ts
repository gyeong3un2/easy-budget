import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../lib/db";

export function useCurrentLedgerId() {
  return useLiveQuery(async () => (await db.settings.get(1))?.currentLedgerId, []);
}
export function useCurrentLedger() {
  return useLiveQuery(async () => {
    const lid = (await db.settings.get(1))?.currentLedgerId;
    return lid != null ? db.ledgers.get(lid) : undefined;
  }, []);
}
export function useTransactions() {
  return useLiveQuery(async () => {
    const lid = (await db.settings.get(1))?.currentLedgerId;
    if (lid == null) return [];
    const arr = await db.transactions.where("ledgerId").equals(lid).sortBy("date");
    return arr.reverse();
  }, []) ?? [];
}
export function useLedgers() {
  return useLiveQuery(() => db.ledgers.orderBy("id").toArray(), []) ?? [];
}
export function useCards() {
  return useLiveQuery(async () => {
    const lid = (await db.settings.get(1))?.currentLedgerId;
    return lid != null ? db.cards.where("ledgerId").equals(lid).toArray() : [];
  }, []) ?? [];
}
export function useCategories() {
  return useLiveQuery(() => db.categories.orderBy("id").toArray(), []) ?? [];
}
export function useMembers() {
  return useLiveQuery(async () => {
    const lid = (await db.settings.get(1))?.currentLedgerId;
    return lid != null ? db.members.where("ledgerId").equals(lid).toArray() : [];
  }, []) ?? [];
}
export function useIncomeSources() {
  return useLiveQuery(async () => {
    const lid = (await db.settings.get(1))?.currentLedgerId;
    return lid != null ? db.incomeSources.where("ledgerId").equals(lid).toArray() : [];
  }, []) ?? [];
}
