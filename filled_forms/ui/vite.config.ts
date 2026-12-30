import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
export default defineConfig({ plugins: [react()], build: { target: "es2022", chunkSizeWarningLimit: 900 }, server: { proxy: { "/data": "http://127.0.0.1:8560" } } });
