// The default Expo config plus the web setup from the expo-sqlite documentation (docs/18-pwa.md).
// The iPhone app is not affected: it has no .wasm files and does not read these headers.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

if (!config.resolver.assetExts.includes('wasm')) config.resolver.assetExts.push('wasm');

// For SharedArrayBuffer, which only the synchronous API of expo-sqlite uses (the app uses the
// asynchronous one). Seen on Expo CLI 58: they reach the bundles, but not the HTML page itself.
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  middleware(req, res, next);
};

module.exports = config;
