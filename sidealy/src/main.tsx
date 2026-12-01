import { initBotId } from "botid/client/core";
import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import "./index.css";

initBotId({
  protect: [{ method: "POST", path: "/api/chat" }],
});

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Missing #root element.");
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
