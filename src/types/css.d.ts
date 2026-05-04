// Allow side-effect CSS imports like `import 'leaflet/dist/leaflet.css'`.
// Next.js bundles these via webpack; TypeScript needs an ambient declaration
// so the language server doesn't complain.
declare module '*.css'
