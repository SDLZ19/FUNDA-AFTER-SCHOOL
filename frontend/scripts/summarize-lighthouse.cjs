const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const reportDirectory = path.resolve(__dirname, '../artifacts/lighthouse');
const reportFiles = fs.readdirSync(reportDirectory).filter((file) => file.endsWith('.report.json'));
const formatMs = (value) => Number.isFinite(value) ? `${Math.round(value)} ms` : 'N/A';

console.log('Route | Performance | Accessibility | Best Practices | SEO | LCP | CLS | INP | TBT');
for (const file of reportFiles) {
  const { lighthouseResult } = JSON.parse(fs.readFileSync(path.join(reportDirectory, file), 'utf8'));
  const result = lighthouseResult;
  const score = (category) => Math.round((result.categories[category]?.score ?? 0) * 100);
  const metric = (id) => result.audits[id]?.numericValue;
  const route = result.finalDisplayedUrl.replace(/^https?:\/\/[^/]+/, '');
  const lcp = metric('largest-contentful-paint');
  const inp = metric('interaction-to-next-paint');
  const cls = metric('cumulative-layout-shift');
  const tbt = metric('total-blocking-time');
  console.log([
    route,
    score('performance'),
    score('accessibility'),
    score('best-practices'),
    score('seo'),
    formatMs(lcp),
    Number.isFinite(cls) ? cls.toFixed(3) : 'N/A',
    formatMs(inp),
    formatMs(tbt),
  ].join(' | '));
}

const assetDirectory = path.resolve(__dirname, '../dist/assets');
const scriptFiles = fs.readdirSync(assetDirectory).filter((file) => file.endsWith('.js'));
const scriptBuffers = scriptFiles.map((file) => fs.readFileSync(path.join(assetDirectory, file)));
const totalBytes = scriptBuffers.reduce((size, buffer) => size + buffer.length, 0);
const gzipBytes = scriptBuffers.reduce((size, buffer) => size + zlib.gzipSync(buffer).length, 0);
console.log(`Built JavaScript: ${totalBytes} bytes raw, ${gzipBytes} bytes gzipped across ${scriptFiles.length} chunks`);
