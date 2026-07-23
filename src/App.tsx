import { useEffect, useState } from "react";
import { Routes, Route } from "react-router-dom";
import { catchUpInstallments, catchUpSubscriptions } from "./lib/api";
import { useAuth } from "./lib/auth";
import { useApprovedJoinRedirect, useLedgerGate, useLedgers } from "./hooks/useLiveData";
import { useShareIntake } from "./hooks/useShareIntake";
import { syncLedgersToWidget } from "./lib/widgetSync";
import Login from "./screens/Login";
import Onboarding from "./screens/Onboarding";
import BottomNav from "./components/BottomNav";
import PullToRefresh from "./components/PullToRefresh";
import QuickAddSheet from "./components/QuickAddSheet";
import Home from "./screens/Home";
import Transactions from "./screens/Transactions";
import Settings from "./screens/Settings";
import Cards from "./screens/Cards";
import Calendar from "./screens/Calendar";
import Categories from "./screens/Categories";
import CategorySummary from "./screens/CategorySummary";
import CategoryMonth from "./screens/CategoryMonth";
import Subscriptions from "./screens/Subscriptions";
import Installments from "./screens/Installments";
import LedgerManage from "./screens/LedgerManage";

export default function App() {
  const { session, loading, recovery } = useAuth();
  const [sheetOpen, setSheetOpen] = useState(false);
  const share = useShareIntake();
  useEffect(() => { if (share.intent) setSheetOpen(true); }, [share.intent]);
  const ledgers = useLedgers();
  useEffect(() => { syncLedgersToWidget(ledgers); }, [ledgers]);
  useApprovedJoinRedirect();
  const gate = useLedgerGate(session?.user?.id);
  useEffect(() => { if (gate.id) { catchUpInstallments(gate.id); catchUpSubscriptions(gate.id); } }, [gate.id]);
  if (loading) return <div className="min-h-screen" />;
  if (!session || recovery) return <Login />;
  if (!gate.ready) return <div className="min-h-screen" />;
  if (!gate.id) return <Onboarding />;
  return (
    <div className="max-w-md mx-auto min-h-screen pb-[calc(5rem_+_env(safe-area-inset-bottom))]">
      <PullToRefresh>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/history" element={<Transactions />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/ledger" element={<LedgerManage />} />
        <Route path="/cards" element={<Cards />} />
        <Route path="/calendar" element={<Calendar />} />
        <Route path="/categories" element={<Categories />} />
        <Route path="/category-summary" element={<CategorySummary />} />
        <Route path="/category-month" element={<CategoryMonth />} />
        <Route path="/subscriptions" element={<Subscriptions />} />
        <Route path="/installments" element={<Installments />} />
      </Routes>
      </PullToRefresh>
      <BottomNav onAdd={() => setSheetOpen(true)} />
      {sheetOpen && (
        <QuickAddSheet
          key={share.intent ? `${share.intent.ledgerId ?? ""}:${share.intent.text}` : "manual"}
          initialText={share.intent?.text}
          initialLedgerId={share.intent?.ledgerId ?? undefined}
          onClose={() => { setSheetOpen(false); share.clear(); }}
        />
      )}
    </div>
  );
}
