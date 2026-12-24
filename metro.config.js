const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// The browser preview runs SQLite as WebAssembly, which needs these to share memory between threads.
config.resolver.assetExts.push("wasm");
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader("Cross-Origin-Embedder-Policy", "credentialless");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  return middleware(req, res, next);
};

module.exports = config;
