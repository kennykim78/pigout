import puppeteer from 'puppeteer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const resDir = path.join(projectRoot, 'android', 'app', 'src', 'main', 'res');
const rawIconPath = path.join(projectRoot, '.android_images', 'icon.png');
const rawSplashPath = path.join(projectRoot, '.android_images', 'splash_logo.png');
const storeDir = path.join(projectRoot, '.android_images', 'store_screenshots');
const currentBrainDir = 'C:\\Users\\godvi\\.gemini\\antigravity-ide\\brain\\f823ef1d-0d66-4950-a35c-7aef6b9fe550';

const BRAND_ORANGE = '#FD8003';
const BRAND_ORANGE_LIGHT = '#FD8803';
const BRAND_ORANGE_DARK = '#FA7503';
const BRAND_CREAM = '#FDF9ED';

const densities = [
  { name: 'mipmap-mdpi', launcherSize: 48, foregroundSize: 108 },
  { name: 'mipmap-hdpi', launcherSize: 72, foregroundSize: 162 },
  { name: 'mipmap-xhdpi', launcherSize: 96, foregroundSize: 216 },
  { name: 'mipmap-xxhdpi', launcherSize: 144, foregroundSize: 324 },
  { name: 'mipmap-xxxhdpi', launcherSize: 192, foregroundSize: 432 },
];

const splashConfigs = [
  { dir: 'drawable', width: 480, height: 800 },
  { dir: 'drawable-port-mdpi', width: 320, height: 480 },
  { dir: 'drawable-port-hdpi', width: 480, height: 800 },
  { dir: 'drawable-port-xhdpi', width: 720, height: 1280 },
  { dir: 'drawable-port-xxhdpi', width: 960, height: 1600 },
  { dir: 'drawable-port-xxxhdpi', width: 1280, height: 1920 },
  { dir: 'drawable-land-mdpi', width: 480, height: 320 },
  { dir: 'drawable-land-hdpi', width: 800, height: 480 },
  { dir: 'drawable-land-xhdpi', width: 1280, height: 720 },
  { dir: 'drawable-land-xxhdpi', width: 1600, height: 960 },
  { dir: 'drawable-land-xxxhdpi', width: 1920, height: 1280 },
];

async function generateAll() {
  console.log('=== [MediEat Asset Generation Pipeline] Starting ===');
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();

  const iconBase64 = fs.readFileSync(rawIconPath).toString('base64');
  const splashBase64 = fs.readFileSync(rawSplashPath).toString('base64');
  const iconDataUri = `data:image/png;base64,${iconBase64}`;
  const splashDataUri = `data:image/png;base64,${splashBase64}`;

  // STEP 1: Extract Transparent White Symbol (Fork + Spoon Cross)
  console.log('[Step 1] Extracting pure white symbol & transparent logo...');
  await page.setViewport({ width: 1254, height: 1254, deviceScaleFactor: 1 });
  await page.setContent(`
    <!DOCTYPE html>
    <html>
    <body style="margin:0; background:transparent;">
      <canvas id="c" width="1254" height="1254"></canvas>
      <script>
        const img = new Image();
        img.src = "${iconDataUri}";
        img.onload = () => {
          const canvas = document.getElementById('c');
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          const imgData = ctx.getImageData(0, 0, 1254, 1254);
          const data = imgData.data;

          for (let y = 0; y < 1254; y++) {
            for (let x = 0; x < 1254; x++) {
              const idx = (y * 1254 + x) * 4;
              const r = data[idx];
              const g = data[idx + 1];
              const b = data[idx + 2];

              const isCenterArea = (x >= 180 && x <= 1074 && y >= 140 && y <= 1114);
              const isWhite = (r > 240 && g > 240 && b > 240);

              if (isCenterArea && isWhite) {
                data[idx] = 255;
                data[idx + 1] = 255;
                data[idx + 2] = 255;
                data[idx + 3] = 255;
              } else {
                data[idx + 3] = 0;
              }
            }
          }
          ctx.putImageData(imgData, 0, 0);
          window.__extractedSymbol = true;
        };
      </script>
    </body>
    </html>
  `);

  await page.waitForFunction('window.__extractedSymbol === true');
  const symbolBase64 = await page.evaluate(() => {
    const canvas = document.getElementById('c');
    return canvas.toDataURL('image/png');
  });
  const symbolBuffer = Buffer.from(symbolBase64.replace(/^data:image\/png;base64,/, ''), 'base64');
  const symbolFilePath = path.join(projectRoot, 'src', 'assets', 'images', 'medieat_symbol_white.png');
  fs.writeFileSync(symbolFilePath, symbolBuffer);
  console.log(`Saved transparent symbol to ${symbolFilePath}`);

  // Extract transparent wordmark logo
  await page.setViewport({ width: 2814, height: 1536, deviceScaleFactor: 1 });
  await page.setContent(`
    <body style="margin:0; background:transparent;">
      <canvas id="c2" width="2814" height="1536"></canvas>
      <script>
        const img2 = new Image();
        img2.src = "${splashDataUri}";
        img2.onload = () => {
          const canvas = document.getElementById('c2');
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img2, 0, 0);
          const imgData = ctx.getImageData(0, 0, 2814, 1536);
          const d = imgData.data;
          
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i];
            const g = d[i+1];
            const b = d[i+2];
            
            if (r > 240 && g > 235 && b > 215) {
              d[i+3] = 0;
            } else if (r > 230 && g > 210 && b > 180) {
              const alpha = 1 - Math.min(1, Math.max(0, (b - 180) / 35));
              d[i+3] = Math.round(alpha * 255);
            }
          }
          ctx.putImageData(imgData, 0, 0);
          window.__extractedLogo = true;
        };
      </script>
    </body>
  `);

  await page.waitForFunction('window.__extractedLogo === true');
  const transparentLogoB64 = await page.evaluate(() => {
    return document.getElementById('c2').toDataURL('image/png');
  });
  const transparentLogoBuf = Buffer.from(transparentLogoB64.replace(/^data:image\/png;base64,/, ''), 'base64');
  const transparentLogoPath = path.join(projectRoot, 'src', 'assets', 'images', 'medieat_logo_transparent.png');
  fs.writeFileSync(transparentLogoPath, transparentLogoBuf);
  console.log(`Saved transparent logo to ${transparentLogoPath}`);

  // Copy raw assets to src/assets/images
  const srcSplashPath = path.join(projectRoot, 'src', 'assets', 'images', 'medieat_splash_logo.png');
  fs.copyFileSync(rawSplashPath, srcSplashPath);
  const srcAppIconPath = path.join(projectRoot, 'src', 'assets', 'images', 'medieat_app_icon.png');
  fs.copyFileSync(rawIconPath, srcAppIconPath);

  // STEP 2: Generate Android Mipmap Icons
  console.log('[Step 2] Generating Android Mipmap Icons...');
  for (const d of densities) {
    const targetDir = path.join(resDir, d.name);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    // 2.1 ic_launcher.png (Squircle Orange Icon)
    await page.setViewport({ width: d.launcherSize, height: d.launcherSize, deviceScaleFactor: 1 });
    await page.setContent(`
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            width: ${d.launcherSize}px;
            height: ${d.launcherSize}px;
            background: transparent;
            display: flex;
            justify-content: center;
            align-items: center;
            overflow: hidden;
          }
          .squircle-bg {
            width: 100%;
            height: 100%;
            border-radius: ${Math.round(d.launcherSize * 0.22)}px;
            background: linear-gradient(135deg, ${BRAND_ORANGE_LIGHT} 0%, ${BRAND_ORANGE_DARK} 100%);
            display: flex;
            justify-content: center;
            align-items: center;
            overflow: hidden;
            box-shadow: inset 0 1px 2px rgba(255,255,255,0.3);
          }
          img {
            width: 72%;
            height: 72%;
            object-fit: contain;
            filter: drop-shadow(0 2px 4px rgba(0,0,0,0.15));
          }
        </style>
      </head>
      <body>
        <div class="squircle-bg">
          <img src="${symbolBase64}" />
        </div>
      </body>
      </html>
    `);
    await page.screenshot({ path: path.join(targetDir, 'ic_launcher.png'), omitBackground: true });

    // 2.2 ic_launcher_round.png (Circle Orange Icon)
    await page.setContent(`
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            width: ${d.launcherSize}px;
            height: ${d.launcherSize}px;
            background: transparent;
            display: flex;
            justify-content: center;
            align-items: center;
            overflow: hidden;
          }
          .circle-bg {
            width: 100%;
            height: 100%;
            border-radius: 50%;
            background: linear-gradient(135deg, ${BRAND_ORANGE_LIGHT} 0%, ${BRAND_ORANGE_DARK} 100%);
            display: flex;
            justify-content: center;
            align-items: center;
            overflow: hidden;
          }
          img {
            width: 70%;
            height: 70%;
            object-fit: contain;
            filter: drop-shadow(0 2px 4px rgba(0,0,0,0.15));
          }
        </style>
      </head>
      <body>
        <div class="circle-bg">
          <img src="${symbolBase64}" />
        </div>
      </body>
      </html>
    `);
    await page.screenshot({ path: path.join(targetDir, 'ic_launcher_round.png'), omitBackground: true });

    // 2.3 ic_launcher_foreground.png (Adaptive Icon Foreground, 66dp Safe Area in 108dp canvas)
    await page.setViewport({ width: d.foregroundSize, height: d.foregroundSize, deviceScaleFactor: 1 });
    await page.setContent(`
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            width: ${d.foregroundSize}px;
            height: ${d.foregroundSize}px;
            background: transparent;
            display: flex;
            justify-content: center;
            align-items: center;
            overflow: hidden;
          }
          img {
            width: 52%;
            height: 52%;
            object-fit: contain;
            filter: drop-shadow(0 4px 10px rgba(0,0,0,0.18));
          }
        </style>
      </head>
      <body>
        <img src="${symbolBase64}" />
      </body>
      </html>
    `);
    await page.screenshot({ path: path.join(targetDir, 'ic_launcher_foreground.png'), omitBackground: true });
    console.log(`Generated mipmaps for ${d.name} (Launcher: ${d.launcherSize}px, Foreground: ${d.foregroundSize}px)`);
  }

  // STEP 3: Update ic_launcher_background.xml
  console.log('[Step 3] Updating ic_launcher_background.xml...');
  const bgXmlPath = path.join(resDir, 'values', 'ic_launcher_background.xml');
  const bgXmlContent = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">${BRAND_ORANGE}</color>
</resources>
`;
  fs.writeFileSync(bgXmlPath, bgXmlContent, 'utf-8');

  // STEP 4: Generate Native Splash Drawables with transparent logo
  console.log('[Step 4] Generating Android Native Splash Drawables...');
  for (const s of splashConfigs) {
    const targetDir = path.join(resDir, s.dir);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    await page.setViewport({ width: s.width, height: s.height, deviceScaleFactor: 1 });
    const logoWidth = Math.min(s.width * 0.75, 460);

    await page.setContent(`
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            width: ${s.width}px;
            height: ${s.height}px;
            background: ${BRAND_CREAM};
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
            overflow: hidden;
          }
          .logo-box {
            width: ${logoWidth}px;
            display: flex;
            justify-content: center;
            align-items: center;
          }
          img {
            width: 100%;
            height: auto;
            object-fit: contain;
          }
        </style>
      </head>
      <body>
        <div class="logo-box">
          <img src="${transparentLogoB64}" />
        </div>
      </body>
      </html>
    `);
    const splashPath = path.join(targetDir, 'splash.png');
    await page.screenshot({ path: splashPath, omitBackground: false });
    console.log(`Generated Native Splash: ${s.dir}/splash.png (${s.width}x${s.height})`);
  }

  // STEP 5: Generate Store 512x512 Icon & Public Favicon
  console.log('[Step 5] Generating Store 512 Icon & Favicons...');
  await page.setViewport({ width: 512, height: 512, deviceScaleFactor: 1 });
  await page.setContent(`
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
          width: 512px;
          height: 512px;
          background: transparent;
          display: flex;
          justify-content: center;
          align-items: center;
          overflow: hidden;
        }
        .squircle-bg {
          width: 512px;
          height: 512px;
          border-radius: 115px;
          background: linear-gradient(135deg, ${BRAND_ORANGE_LIGHT} 0%, ${BRAND_ORANGE_DARK} 100%);
          display: flex;
          justify-content: center;
          align-items: center;
          overflow: hidden;
          box-shadow: 0 16px 36px rgba(253, 128, 3, 0.35);
        }
        img {
          width: 72%;
          height: 72%;
          object-fit: contain;
          filter: drop-shadow(0 8px 16px rgba(0,0,0,0.18));
        }
      </style>
    </head>
    <body>
      <div class="squircle-bg">
        <img src="${symbolBase64}" />
      </div>
    </body>
    </html>
  `);

  const storeIconPath = path.join(storeDir, 'chekyak_icon_512.png');
  await page.screenshot({ path: storeIconPath, omitBackground: true });
  console.log(`Saved Store Icon 512: ${storeIconPath}`);

  // Public Favicon
  const publicFavicon = path.join(projectRoot, 'public', 'favicon.png');
  await page.screenshot({ path: publicFavicon, omitBackground: true });
  console.log(`Saved Public Favicon: ${publicFavicon}`);

  // pigout-app Assets
  const pigoutAssetsDir = path.join(projectRoot, 'pigout-app', 'assets', 'images');
  if (fs.existsSync(pigoutAssetsDir)) {
    await page.screenshot({ path: path.join(pigoutAssetsDir, 'icon.png'), omitBackground: false });
    await page.screenshot({ path: path.join(pigoutAssetsDir, 'splash-icon.png'), omitBackground: false });
    await page.screenshot({ path: path.join(pigoutAssetsDir, 'favicon.png'), omitBackground: true });
    await page.screenshot({ path: path.join(pigoutAssetsDir, 'android-icon-foreground.png'), omitBackground: true });
    fs.writeFileSync(path.join(pigoutAssetsDir, 'android-icon-background.png'), symbolBuffer);
  }

  // STEP 6: Redesign Store PR Banner (banner_pr_1024.png)
  console.log('[Step 6] Redesigning Store PR Banner (1024x500)...');
  const bannerSourcePath = path.join(storeDir, 'banner_pr_1024.png');
  const bannerBase64 = fs.readFileSync(bannerSourcePath).toString('base64');

  await page.setViewport({ width: 1024, height: 500, deviceScaleFactor: 2 });
  await page.setContent(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8" />
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
          width: 1024px;
          height: 500px;
          position: relative;
          overflow: hidden;
          background: #D8F7F2;
          font-family: -apple-system, BlinkMacSystemFont, 'Pretendard', 'Noto Sans KR', sans-serif;
        }
        .banner-bg {
          position: absolute;
          top: 0;
          left: 0;
          width: 1024px;
          height: 500px;
          z-index: 1;
        }
        .patch {
          position: absolute;
          right: -20px;
          bottom: -20px;
          width: 320px;
          height: 300px;
          border-radius: 50%;
          background: radial-gradient(circle at 60% 60%, rgba(216, 247, 242, 1) 0%, rgba(216, 247, 242, 0.98) 60%, rgba(216, 247, 242, 0) 100%);
          filter: blur(6px);
          z-index: 5;
        }
        .icon-badge {
          position: absolute;
          right: 32px;
          bottom: 22px;
          z-index: 10;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          width: 190px;
        }
        .app-icon {
          width: 116px;
          height: 116px;
          border-radius: 26px;
          box-shadow: 0 16px 32px rgba(253, 128, 3, 0.38), 0 6px 12px rgba(0,0,0,0.12);
          margin-bottom: 8px;
        }
        .title {
          font-size: 23px;
          font-weight: 900;
          color: #1A365D;
          letter-spacing: -0.5px;
          line-height: 1.2;
          text-align: center;
          display: flex;
          align-items: center;
          gap: 2px;
        }
        .title .brand-accent {
          color: ${BRAND_ORANGE};
        }
        .subtitle {
          font-size: 11px;
          font-weight: 700;
          color: #4A5568;
          letter-spacing: -0.3px;
          margin-top: 3px;
          text-align: center;
        }
      </style>
    </head>
    <body>
      <img class="banner-bg" src="data:image/png;base64,${bannerBase64}" />
      <div class="patch"></div>
      <div class="icon-badge">
        <img class="app-icon" src="${symbolBase64}" style="background: linear-gradient(135deg, ${BRAND_ORANGE_LIGHT} 0%, ${BRAND_ORANGE_DARK} 100%); padding: 14px;" />
        <div class="title"><span class="brand-accent">메디</span>잇</div>
        <div class="subtitle">개인 맞춤형 음식·약 AI 분석</div>
      </div>
    </body>
    </html>
  `);

  await page.screenshot({ path: bannerSourcePath });
  console.log(`Updated Store PR Banner: ${bannerSourcePath}`);

  // STEP 7: Redesign Store Intro Screenshot (checkyak_1-intro.png)
  console.log('[Step 7] Redesigning Store Intro Screenshot (860x1840)...');
  const introSourcePath = path.join(storeDir, 'checkyak_1-intro.png');
  const introBase64 = fs.readFileSync(introSourcePath).toString('base64');

  await page.setViewport({ width: 860, height: 1840, deviceScaleFactor: 1 });
  await page.setContent(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8" />
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
          width: 860px;
          height: 1840px;
          position: relative;
          overflow: hidden;
          background: #C4F3EC;
          font-family: -apple-system, BlinkMacSystemFont, 'Pretendard', 'Noto Sans KR', sans-serif;
        }
        .bg-img {
          position: absolute;
          top: 0;
          left: 0;
          width: 860px;
          height: 1840px;
          z-index: 1;
        }
        .top-text-patch {
          position: absolute;
          left: 240px;
          top: 366px;
          width: 380px;
          height: 84px;
          border-radius: 42px;
          background: radial-gradient(ellipse at 50% 50%, rgba(197, 237, 235, 1) 40%, rgba(197, 237, 235, 0.98) 75%, rgba(197, 237, 235, 0) 100%);
          filter: blur(2px);
          z-index: 4;
        }
        .top-brand-text {
          position: absolute;
          left: 0;
          right: 0;
          top: 372px;
          text-align: center;
          font-size: 38px;
          font-weight: 900;
          color: ${BRAND_ORANGE};
          letter-spacing: -0.5px;
          line-height: 1;
          z-index: 5;
          filter: drop-shadow(0 1px 2px rgba(0,0,0,0.06));
        }

        /* Inside the phone screen mockup */
        .phone-screen-overlay {
          position: absolute;
          left: 147px;
          top: 676px;
          width: 566px;
          height: 1164px;
          background: ${BRAND_CREAM};
          border-radius: 65px 65px 0 0;
          z-index: 5;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding-bottom: 120px;
          overflow: hidden;
          box-shadow: inset 0 0 40px rgba(0,0,0,0.05);
        }
        .dynamic-island {
          position: absolute;
          top: 24px;
          width: 170px;
          height: 48px;
          background: #000000;
          border-radius: 24px;
          z-index: 10;
        }
        .screen-logo {
          width: 360px;
          height: auto;
          margin-bottom: 24px;
          z-index: 6;
        }
        .screen-tagline {
          font-family: -apple-system, BlinkMacSystemFont, 'Noto Sans KR', sans-serif;
          color: #4A5568;
          font-size: 24px;
          font-weight: 600;
          text-align: center;
          line-height: 1.45;
          margin-bottom: 45px;
          z-index: 6;
        }
        .screen-tagline span {
          color: ${BRAND_ORANGE};
          font-weight: 800;
        }
        .spinner {
          width: 44px;
          height: 44px;
          border: 4px solid rgba(253, 128, 3, 0.2);
          border-top: 4px solid ${BRAND_ORANGE};
          border-radius: 50%;
          animation: spin 1s linear infinite;
          z-index: 6;
        }
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        .phone-frame-border {
          position: absolute;
          left: 130px;
          top: 660px;
          width: 600px;
          height: 1180px;
          border: 17px solid #1C1C1E;
          border-bottom: none;
          border-radius: 80px 80px 0 0;
          pointer-events: none;
          z-index: 20;
          box-shadow: 0 25px 60px rgba(0,0,0,0.25);
        }
      </style>
    </head>
    <body>
      <img class="bg-img" src="data:image/png;base64,${introBase64}" />
      
      <div class="top-text-patch"></div>
      <div class="top-brand-text">메디잇</div>

      <div class="phone-screen-overlay">
        <div class="dynamic-island"></div>
        <img class="screen-logo" src="${transparentLogoB64}" />
        <p class="screen-tagline">
          음식과 약의 상호작용 분석,<br />
          <span>메디잇에서 안전하게!</span>
        </p>
        <div class="spinner"></div>
      </div>
      
      <div class="phone-frame-border"></div>
    </body>
    </html>
  `);

  await page.screenshot({ path: introSourcePath });
  console.log(`Updated Store Intro Screenshot: ${introSourcePath}`);

  // STEP 8: Save Previews in Artifact Directory
  console.log('[Step 8] Saving previews in conversation artifacts...');
  if (fs.existsSync(currentBrainDir)) {
    const updatedIntroB64 = fs.readFileSync(introSourcePath).toString('base64');
    await page.setViewport({ width: 860, height: 1840, deviceScaleFactor: 1 });
    await page.setContent(`<body style="margin:0;"><img src="data:image/png;base64,${updatedIntroB64}" style="width:860px;" /></body>`);
    await page.screenshot({ path: path.join(currentBrainDir, 'intro_screenshot_preview.png') });

    const updatedBannerB64 = fs.readFileSync(bannerSourcePath).toString('base64');
    await page.setViewport({ width: 1024, height: 500, deviceScaleFactor: 1 });
    await page.setContent(`<body style="margin:0;"><img src="data:image/png;base64,${updatedBannerB64}" style="width:1024px;" /></body>`);
    await page.screenshot({ path: path.join(currentBrainDir, 'banner_preview.png') });

    const updatedStoreIconB64 = fs.readFileSync(storeIconPath).toString('base64');
    await page.setViewport({ width: 512, height: 512, deviceScaleFactor: 1 });
    await page.setContent(`<body style="margin:0; background:#eee; display:flex; justify-content:center; align-items:center; height:512px;"><img src="data:image/png;base64,${updatedStoreIconB64}" style="width:400px;" /></body>`);
    await page.screenshot({ path: path.join(currentBrainDir, 'store_icon_preview.png') });
  }

  await browser.close();
  console.log('=== [MediEat Asset Generation Pipeline] Successfully Completed! ===');
}

generateAll().catch(err => {
  console.error('Fatal error during generation:', err);
  process.exit(1);
});
