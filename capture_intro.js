import puppeteer from 'puppeteer';
import path from 'path';

(async () => {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 375, height: 812, isMobile: true, hasTouch: true });

  const outputDir = 'C:\\Users\\godvi\\.gemini\\antigravity\\brain\\574bc39c-7731-4738-a09c-da3cca7dbd36';
  const targetUrl = 'http://localhost:5175/';

  console.log('Navigating to Intro...');
  try {
    await page.goto(targetUrl, { waitUntil: 'networkidle0', timeout: 30000 });
    // 인트로 스플래시 대기
    await new Promise(r => setTimeout(r, 2000)); 
    
    const screenshotPath = path.join(outputDir, 'intro_screenshot_new.png');
    await page.screenshot({ path: screenshotPath });
    console.log('Screenshot saved to', screenshotPath);
  } catch(e) {
    console.error('Error taking screenshot:', e);
  } finally {
    await browser.close();
  }
})();
