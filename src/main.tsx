import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import App from "./App";
import { AuthProvider } from "./lib/auth";
import "@tabler/icons-webfont/dist/tabler-icons.min.css";
import "./index.css";

// 위젯과 공유하는 App Group으로 Preferences 저장소를 설정(네이티브 전용).
if (Capacitor.isNativePlatform()) {
  Preferences.configure({ group: "group.com.simplebudget.app" });
}

// basename은 Vite의 base(로컬 "/", 배포 "/simple-budget/")를 따라감.
// 정적 호스팅 하위 경로 새로고침은 빌드 시 생성되는 404.html 폴백으로 처리(vite.config).
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
