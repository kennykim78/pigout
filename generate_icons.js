import puppeteer from 'puppeteer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const projectRoot = path.resolve(__dirname, '.');
const resDir = path.join(projectRoot, 'android', 'app', 'src', 'main', 'res');

const pngLogoPath = path.join(projectRoot, 'src', 'assets', 'images', 'checkyak_logo.png');
const pngBase64 = fs.readFileSync(pngLogoPath).toString('base64');
const imgDataUri = `data:image/png;base64,${pngBase64}`;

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

async function generateIcons() {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();

  console.log('1. Generating Android Mipmap Icons...');

  for (const d of densities) {
    const targetDir = path.join(resDir, d.name);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    // 1.1 ic_launcher.png (Square / Rounded Red Icon)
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
            background: #EF3024;
            display: flex;
            justify-content: center;
            align-items: center;
            overflow: hidden;
          }
          img {
            width: 100%;
            height: 100%;
            object-fit: contain;
          }
        </style>
      </head>
      <body>
        <img src="${imgDataUri}" />
      </body>
      </html>
    `);
    const launcherPath = path.join(targetDir, 'ic_launcher.png');
    await page.screenshot({ path: launcherPath, omitBackground: false });
    console.log(`Generated: ${launcherPath} (${d.launcherSize}x${d.launcherSize})`);

    // 1.2 ic_launcher_round.png (Circle Red Icon)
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
            background: #EF3024;
            display: flex;
            justify-content: center;
            align-items: center;
            overflow: hidden;
          }
          img {
            width: 90%;
            height: 90%;
            object-fit: contain;
          }
        </style>
      </head>
      <body>
        <div class="circle-bg">
          <img src="${imgDataUri}" />
        </div>
      </body>
      </html>
    `);
    const roundPath = path.join(targetDir, 'ic_launcher_round.png');
    await page.screenshot({ path: roundPath, omitBackground: true });
    console.log(`Generated: ${roundPath} (${d.launcherSize}x${d.launcherSize})`);

    // 1.3 ic_launcher_foreground.png (Adaptive Icon Foreground)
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
            width: 72%;
            height: 72%;
            object-fit: contain;
            filter: drop-shadow(0 4px 12px rgba(0,0,0,0.15));
          }
        </style>
      </head>
      <body>
        <img src="${imgDataUri}" />
      </body>
      </html>
    `);
    const foregroundPath = path.join(targetDir, 'ic_launcher_foreground.png');
    await page.screenshot({ path: foregroundPath, omitBackground: true });
    console.log(`Generated: ${foregroundPath} (${d.foregroundSize}x${d.foregroundSize})`);
  }

  console.log('2. Generating Android Native Splash Drawables...');

  for (const s of splashConfigs) {
    const targetDir = path.join(resDir, s.dir);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    await page.setViewport({ width: s.width, height: s.height, deviceScaleFactor: 1 });
    const logoSize = Math.min(s.width, s.height) * 0.45;

    await page.setContent(`
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            width: ${s.width}px;
            height: ${s.height}px;
            background: #EF3024;
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
            overflow: hidden;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          }
          .logo-container {
            width: ${logoSize}px;
            height: ${logoSize}px;
            display: flex;
            justify-content: center;
            align-items: center;
          }
          img {
            max-width: 100%;
            max-height: 100%;
            object-fit: contain;
            filter: drop-shadow(0 8px 24px rgba(0,0,0,0.2));
          }
        </style>
      </head>
      <body>
        <div class="logo-container">
          <img src="${imgDataUri}" />
        </div>
      </body>
      </html>
    `);
    const splashPath = path.join(targetDir, 'splash.png');
    await page.screenshot({ path: splashPath, omitBackground: false });
    console.log(`Generated Splash: ${splashPath} (${s.width}x${s.height})`);
  }

  console.log('3. Generating Store & Web Icons...');

  // 3.1 Store 512x512 High-Res Icon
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
          background: #EF3024;
          display: flex;
          justify-content: center;
          align-items: center;
          overflow: hidden;
          border-radius: 96px;
        }
        img {
          width: 90%;
          height: 90%;
          object-fit: contain;
        }
      </style>
    </head>
    <body>
      <img src="${imgDataUri}" />
    </body>
    </html>
  `);
  const storeIconDir = path.join(projectRoot, '.android_images', 'store_screenshots');
  if (!fs.existsSync(storeIconDir)) {
    fs.mkdirSync(storeIconDir, { recursive: true });
  }
  const storeIconPath = path.join(storeIconDir, 'chekyak_icon_512.png');
  await page.screenshot({ path: storeIconPath, omitBackground: true });
  console.log(`Generated High-Res Store Icon: ${storeIconPath} (512x512)`);

  // 3.2 Public Favicon
  const publicDir = path.join(projectRoot, 'public');
  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }
  const publicIconPath = path.join(publicDir, 'favicon.png');
  await page.screenshot({ path: publicIconPath, omitBackground: false });
  console.log(`Generated Public Favicon: ${publicIconPath}`);

  // 3.3 pigout-app Assets
  const pigoutAssetsDir = path.join(projectRoot, 'pigout-app', 'assets', 'images');
  if (fs.existsSync(pigoutAssetsDir)) {
    // 1024x1024 app icon
    await page.setViewport({ width: 1024, height: 1024, deviceScaleFactor: 1 });
    await page.setContent(`
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            width: 1024px;
            height: 1024px;
            background: #EF3024;
            display: flex;
            justify-content: center;
            align-items: center;
            overflow: hidden;
          }
          img {
            width: 85%;
            height: 85%;
            object-fit: contain;
          }
        </style>
      </head>
      <body>
        <img src="${imgDataUri}" />
      </body>
      </html>
    `);
    await page.screenshot({ path: path.join(pigoutAssetsDir, 'icon.png'), omitBackground: false });
    await page.screenshot({ path: path.join(pigoutAssetsDir, 'splash-icon.png'), omitBackground: false });

    // 512x512 foreground & background
    await page.setViewport({ width: 512, height: 512, deviceScaleFactor: 1 });
    await page.screenshot({ path: path.join(pigoutAssetsDir, 'android-icon-foreground.png'), omitBackground: true });
    await page.screenshot({ path: path.join(pigoutAssetsDir, 'android-icon-background.png'), omitBackground: false });
    await page.screenshot({ path: path.join(pigoutAssetsDir, 'favicon.png'), omitBackground: false });
    console.log(`Updated pigout-app assets in: ${pigoutAssetsDir}`);
  }

  // 4. Generate Splash Screen Preview for Artifact
  const artifactDir = 'C:/Users/godvi/.gemini/antigravity/brain/48e7d4fd-a9e8-47f1-b8f1-f03746f07ba3';
  if (fs.existsSync(artifactDir)) {
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
    await page.setContent(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8" />
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            background-color: #EF3024;
            color: white;
            width: 390px;
            height: 844px;
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            position: relative;
            overflow: hidden;
          }
          .bg-glow-1 {
            position: absolute;
            top: -10%;
            left: -10%;
            width: 60%;
            height: 50%;
            background: rgba(255,255,255,0.1);
            border-radius: 50%;
            filter: blur(40px);
          }
          .bg-glow-2 {
            position: absolute;
            bottom: -10%;
            right: -10%;
            width: 50%;
            height: 40%;
            background: rgba(0,0,0,0.1);
            border-radius: 50%;
            filter: blur(30px);
          }
          .content {
            z-index: 10;
            display: flex;
            flex-direction: column;
            align-items: center;
          }
          .logo-img {
            width: 190px;
            height: auto;
            margin-bottom: 24px;
            border-radius: 28px;
            box-shadow: 0 20px 35px rgba(0,0,0,0.25);
          }
          .tagline {
            font-size: 18px;
            font-weight: 600;
            color: rgba(255,255,255,0.92);
            margin-bottom: 48px;
            text-align: center;
            line-height: 1.5;
          }
          .tagline span {
            color: white;
            font-weight: 800;
          }
          .spinner {
            width: 36px;
            height: 36px;
            border: 3.5px solid rgba(255,255,255,0.3);
            border-top: 3.5px solid #ffffff;
            border-radius: 50%;
            animation: spin 1s linear infinite;
          }
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
          .footer {
            position: absolute;
            bottom: 24px;
            padding: 0 32px;
            font-size: 11px;
            color: rgba(255,255,255,0.7);
            text-align: center;
            line-height: 1.4;
            z-index: 10;
          }
        </style>
      </head>
      <body>
        <div class="bg-glow-1"></div>
        <div class="bg-glow-2"></div>
        <div class="content">
          <img class="logo-img" src="${imgDataUri}" />
          <p class="tagline">
            음식과 약의 상호작용 분석, <br />
            <span>Checkyak에서 안전하게!</span>
          </p>
          <div class="spinner"></div>
        </div>
        <div class="footer">
          본 앱은 판단을 보조하는 수단이며,<br/>
          건강 관련 결정은 전문의와 상의해야 합니다.
        </div>
      </body>
      </html>
    `);
    const previewPath = path.join(artifactDir, 'splash_preview.png');
    await page.screenshot({ path: previewPath });
    console.log(`Generated Artifact Splash Preview: ${previewPath}`);
  }

  console.log('4. Updating Store Intro Screenshot (checkyak_1-intro.png)...');
  const storeDir = path.join(projectRoot, '.android_images', 'store_screenshots');
  const scrDir = path.join(projectRoot, '.android_images', 'screenshot');
  const uploadIntroPath = path.join(artifactDir, '.user_uploaded', 'media_1787017119354.png');
  const uploadBannerPath = path.join(artifactDir, '.user_uploaded', 'media_1787017119443.png');

  const introSourcePath = fs.existsSync(uploadIntroPath) ? uploadIntroPath : path.join(storeDir, 'checkyak_1-intro.png');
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
        }
        .bg-img {
          position: absolute;
          top: 0;
          left: 0;
          width: 860px;
          height: 1840px;
          z-index: 1;
        }
        /* Inside the phone screen mockup */
        .phone-screen-overlay {
          position: absolute;
          left: 147px;
          top: 676px;
          width: 566px;
          height: 1164px;
          background: #EF3024;
          border-radius: 65px 65px 0 0;
          z-index: 5;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding-bottom: 120px;
          overflow: hidden;
          box-shadow: inset 0 0 40px rgba(0,0,0,0.1);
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
          width: 250px;
          height: auto;
          margin-bottom: 28px;
          z-index: 6;
          filter: drop-shadow(0 10px 20px rgba(0,0,0,0.2));
        }
        .screen-tagline {
          font-family: -apple-system, BlinkMacSystemFont, 'Noto Sans KR', sans-serif;
          color: rgba(255,255,255,0.95);
          font-size: 26px;
          font-weight: 600;
          text-align: center;
          line-height: 1.45;
          margin-bottom: 50px;
          z-index: 6;
        }
        .screen-tagline span {
          color: #ffffff;
          font-weight: 800;
        }
        .spinner {
          width: 48px;
          height: 48px;
          border: 4px solid rgba(255,255,255,0.3);
          border-top: 4px solid #ffffff;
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
      
      <div class="phone-screen-overlay">
        <div class="dynamic-island"></div>
        <img class="screen-logo" src="${imgDataUri}" />
        <p class="screen-tagline">
          음식과 약의 상호작용 분석,<br />
          <span>Checkyak에서 안전하게!</span>
        </p>
        <div class="spinner"></div>
      </div>
      
      <div class="phone-frame-border"></div>
    </body>
    </html>
  `);

  const updatedIntroPath = path.join(storeDir, 'checkyak_1-intro.png');
  await page.screenshot({ path: updatedIntroPath });
  console.log(`Updated Store Intro Screenshot: ${updatedIntroPath} (860x1840)`);

  const scrIntroPath = path.join(scrDir, 'app_scr_1_intro.png');
  await page.screenshot({ path: scrIntroPath });

  console.log('5. Updating PR Banner (banner_pr_1024.png)...');

  const appIconPath = path.join(projectRoot, 'src', 'assets', 'images', 'checkyak_app_icon.png');
  const appIconBase64 = fs.existsSync(appIconPath) 
    ? fs.readFileSync(appIconPath).toString('base64') 
    : fs.readFileSync(path.join(artifactDir, '.user_uploaded', 'media_1787017451579.png')).toString('base64');
  const appIconDataUri = `data:image/png;base64,${appIconBase64}`;

  const bannerSourcePath = path.join(artifactDir, '.user_uploaded', 'media_1787017119443.png');
  const bannerBase64 = fs.existsSync(bannerSourcePath)
    ? fs.readFileSync(bannerSourcePath).toString('base64')
    : fs.readFileSync(path.join(storeDir, 'banner_pr_1024.png')).toString('base64');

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
          font-family: -apple-system, BlinkMacSystemFont, 'Pretendard', 'Noto Sans KR', 'Malgun Gothic', sans-serif;
        }
        .banner-bg {
          position: absolute;
          top: 0;
          left: 0;
          width: 1024px;
          height: 500px;
          z-index: 1;
        }
        /* Soft natural patch to erase old logo without boxy borders */
        .patch {
          position: absolute;
          right: 0px;
          bottom: 0px;
          width: 280px;
          height: 270px;
          background: radial-gradient(circle at 65% 55%, #D4F6F0 0%, #D8F7F2 40%, rgba(216, 247, 242, 0.96) 65%, rgba(216, 247, 242, 0) 100%);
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
          width: 185px;
        }
        .app-icon {
          width: 116px;
          height: 116px;
          border-radius: 26px;
          box-shadow: 0 16px 30px rgba(239, 48, 36, 0.28), 0 6px 12px rgba(0,0,0,0.1);
          margin-bottom: 9px;
        }
        .title {
          font-size: 21px;
          font-weight: 900;
          color: #1A365D;
          letter-spacing: -0.5px;
          line-height: 1.2;
          text-align: center;
        }
        .title span {
          color: #EF3024;
        }
        .subtitle {
          font-size: 11.5px;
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
        <img class="app-icon" src="${appIconDataUri}" />
        <div class="title"><span>체크</span>약</div>
        <div class="subtitle">개인 맞춤형 건강 분석기</div>
      </div>
    </body>
    </html>
  `);

  const updatedBannerStorePath = path.join(storeDir, 'banner_pr_1024.png');
  await page.screenshot({ path: updatedBannerStorePath });
  console.log(`Updated Store PR Banner: ${updatedBannerStorePath} (1024x500)`);

  const updatedBannerScrPath = path.join(scrDir, 'banner_pr.png');
  await page.screenshot({ path: updatedBannerScrPath });

  // Save previews in artifact directory
  await page.screenshot({ path: path.join(artifactDir, 'banner_preview.png') });
  await page.screenshot({ path: path.join(artifactDir, 'banner_preview_v2.png') });

  await page.setViewport({ width: 860, height: 1840, deviceScaleFactor: 1 });
  await page.screenshot({ path: path.join(artifactDir, 'intro_screenshot_preview.png') });

  await browser.close();
  console.log('All icons, splash screens, store screenshots and PR banners successfully generated and unified!');
}

generateIcons().catch(err => {
  console.error('Error generating icons:', err);
  process.exit(1);
});
