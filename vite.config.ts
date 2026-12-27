import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");

  const apiTarget =
    env.VITE_API_URL || "https://testapi.injazyemen.cloud";

  return {
    server: {
      host: "0.0.0.0",
      port: 7750,
      strictPort: true,

      allowedHosts: [
        "asca.professionalacademyedu.com",
        ".professionalacademyedu.com",
        "fusionerp.systems",
        ".fusionerp.systems",
        "localhost",
        "127.0.0.1",
        "192.168.0.132",
      ],

      proxy: {
        "/api": {
          target: apiTarget,
          changeOrigin: true,
          secure: true,

          configure: (proxy) => {
            proxy.on("error", (err) => {
              console.log("proxy error:", err);
            });

            proxy.on("proxyReq", (proxyReq, req) => {
              console.log(
                "Sending Request to Target:",
                req.method,
                req.url
              );

              proxyReq.setHeader(
                "X-Requested-With",
                "XMLHttpRequest"
              );
            });

            proxy.on("proxyRes", (proxyRes, req) => {
              console.log(
                "Received Response:",
                proxyRes.statusCode,
                req.url
              );
            });
          },
        },

        "/sanctum": {
          target: apiTarget,
          changeOrigin: true,
          secure: true,
        },
      },
    },

    preview: {
      host: "0.0.0.0",
      port: 7750,
      strictPort: true,
    },

    plugins: [
      react(),
      mode === "development" && componentTagger(),
    ].filter(Boolean),

    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  };
});
