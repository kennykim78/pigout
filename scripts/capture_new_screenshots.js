import puppeteer from 'puppeteer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const scrDir = path.join(projectRoot, '.android_images', 'screenshot');
const storeDir = path.join(projectRoot, '.android_images', 'store_screenshots');
const brainDir = 'C:\\Users\\godvi\\.gemini\\antigravity-ide\\brain\\f823ef1d-0d66-4950-a35c-7aef6b9fe550';

async function capture() {
  console.log('=== [Capturing New App Screenshots] ===');
  
  // 1. app_scr_1_intro.png
  // Existing app_scr_1_intro.png was 860x1840 store intro mockup graphic.
  // We copy the newly redesigned checkyak_1-intro.png into scrDir/app_scr_1_intro.png
  const storeIntroPath = path.join(storeDir, 'checkyak_1-intro.png');
  const scrIntroPath = path.join(scrDir, 'app_scr_1_intro.png');
  if (fs.existsSync(storeIntroPath)) {
    fs.copyFileSync(storeIntroPath, scrIntroPath);
    console.log(`Copied redesigned store intro to ${scrIntroPath}`);
  }

  // 2. Launch browser to capture real UI on mobile viewport (375x812)
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 375, height: 812, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

  const targetUrl = 'http://localhost:5175';

  // Navigate & seed localStorage
  console.log('Navigating to root and seeding localStorage...');
  await page.goto(`${targetUrl}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.evaluate(() => {
    localStorage.setItem('pigout_device_id', 'capture-test-device');
    localStorage.setItem('checkyak_device_id', 'capture-test-device');
    localStorage.setItem('medieat_device_id', 'capture-test-device');
    localStorage.setItem('checkyak_onboarding_complete', 'true');
    localStorage.setItem('userProfile', JSON.stringify({ birthYear: 1994, gender: '남성', age: 32 }));
    localStorage.setItem('selectedDiseases', JSON.stringify(['당뇨', '고혈압']));
    localStorage.setItem('checkyak-medicine-history', JSON.stringify([
      {
        id: 'med-1',
        medicineName: '아스피린정100mg',
        addedAt: new Date().toISOString()
      }
    ]));
  });

  // Capture Main
  console.log('Capturing Main page (app_scr_2_main.png)...');
  await page.goto(`${targetUrl}/main`, { waitUntil: 'networkidle0', timeout: 30000 });
  await new Promise(r => setTimeout(r, 2000));
  const scrMainPath = path.join(scrDir, 'app_scr_2_main.png');
  await page.screenshot({ path: scrMainPath });
  console.log(`Saved Main screenshot: ${scrMainPath}`);

  // Capture Medicine
  console.log('Capturing Medicine page (app_scr_3_medicine.png)...');
  await page.goto(`${targetUrl}/medicine`, { waitUntil: 'networkidle0', timeout: 30000 });
  await new Promise(r => setTimeout(r, 2000));
  const scrMedPath = path.join(scrDir, 'app_scr_3_medicine.png');
  await page.screenshot({ path: scrMedPath });
  console.log(`Saved Medicine screenshot: ${scrMedPath}`);

  // Also capture raw mobile web intro if useful
  console.log('Capturing mobile web intro page...');
  await page.evaluate(() => {
    localStorage.clear();
  });
  await page.goto(`${targetUrl}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await new Promise(r => setTimeout(r, 1500));
  const webIntroPath = path.join(scrDir, 'app_scr_1_web_intro.png');
  await page.screenshot({ path: webIntroPath });

  await browser.close();

  // Copy to brain artifact directory for user inspection
  if (fs.existsSync(brainDir)) {
    fs.copyFileSync(scrIntroPath, path.join(brainDir, 'scr_1_intro_preview.png'));
    fs.copyFileSync(scrMainPath, path.join(brainDir, 'scr_2_main_preview.png'));
    fs.copyFileSync(scrMedPath, path.join(brainDir, 'scr_3_medicine_preview.png'));
    fs.copyFileSync(webIntroPath, path.join(brainDir, 'scr_1_web_intro_preview.png'));
    console.log(`Saved previews to ${brainDir}`);
  }

  console.log('=== All 3 screenshots captured successfully! ===');
}

capture().catch(err => {
  console.error('Capture error:', err);
  process.exit(1);
});
