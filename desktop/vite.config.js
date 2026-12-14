import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// CSP فقط در نسخهٔ نهایی اعمال می‌شود (حالت dev به اسکریپت inline نیاز دارد)
const csp = {
  name: "csp",
  apply: "build",
  transformIndexHtml: (html) =>
    html.replace(
      "<!--CSP-->",
      `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'none'">`
    ),
};

export default defineConfig({ base: "./", plugins: [react(), csp], server: { port: 5173, strictPort: true } });
