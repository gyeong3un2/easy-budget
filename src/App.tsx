import { useEffect, useState } from "react";
import { Routes, Route } from "react-router-dom";
import { seedDefaults } from "./lib/db";
import BottomNav from "./components/BottomNav";
import QuickAddSheet from "./components/QuickAddSheet";
import Home from "./screens/Home";
import Transactions from "./screens/Transactions";
import Settings from "./screens/Settings";
import Cards from "./screens/Cards";
import Calendar from "./screens/Calendar";
import Categories from "./screens/Categories";

export default function App() {
  const [sheetOpen, setSheetOpen] = useState(false);
  useEffect(() => { seedDefaults(); }, []);
  return (
    <div className="max-w-md mx-auto min-h-screen pb-20">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/history" element={<Transactions />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/cards" element={<Cards />} />
        <Route path="/calendar" element={<Calendar />} />
        <Route path="/categories" element={<Categories />} />
      </Routes>
      <BottomNav onAdd={() => setSheetOpen(true)} />
      {sheetOpen && <QuickAddSheet onClose={() => setSheetOpen(false)} />}
    </div>
  );
}
