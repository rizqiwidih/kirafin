import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const BASE_URL = process.env.SCREENSHOT_BASE_URL ?? 'http://127.0.0.1:3000';
const ROUTES = [
  '/',
  '/wallets',
  '/transactions',
  '/budget',
  '/reports',
  '/settings/ai',
  '/ai',
  '/kalkulator-kpr',
  '/kalkulator-budget-50-30-20',
];
const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'desktop', width: 1280, height: 800 },
];

await mkdir('artifacts/screens', { recursive: true });
const browser = await chromium.launch();

for (const viewport of VIEWPORTS) {
  const page = await browser.newPage({ viewport });
  for (const route of ROUTES) {
    const slug = route === '/' ? 'home' : route.replace(/^\//, '').replaceAll('/', '-');
    await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle' });
    await page.screenshot({
      path: `artifacts/screens/${viewport.name}-${slug}.png`,
      fullPage: true,
    });
  }
  await page.close();
}

await browser.close();
