import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App";
import "@tabler/icons-webfont/dist/tabler-icons.min.css";
import "./index.css";

// GitHub Pages 등 정적 호스팅 하위 경로에서 새로고침 404 없이 동작하도록 HashRouter 사용
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
);
