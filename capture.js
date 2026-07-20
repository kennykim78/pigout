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
  const testFoodPath = 'C:\\Users\\godvi\\.gemini\\antigravity\\brain\\574bc39c-7731-4738-a09c-da3cca7dbd36\\test_food_1782182595824.png';
  const testPillPath = 'C:\\Users\\godvi\\.gemini\\antigravity\\brain\\574bc39c-7731-4738-a09c-da3cca7dbd36\\test_pill_1782182607360.png';

  // 192.168.0.4 또는 localhost
  const targetUrl = 'http://localhost:5175/';
  const backupUrl = 'http://192.168.0.4:5175/';

  async function safeNavigate(url, pathName) {
    console.log(`Navigating to ${url}${pathName}...`);
    try {
      await page.goto(`${url}${pathName}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await new Promise(r => setTimeout(r, 4000));
    } catch (e) {
      console.warn(`Navigation to ${url}${pathName} failed/timeout:`, e.message);
      console.log(`Trying backup navigation to ${backupUrl}${pathName}...`);
      try {
        await page.goto(`${backupUrl}${pathName}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
        await new Promise(r => setTimeout(r, 4000));
      } catch (backupErr) {
        console.error(`Backup navigation also failed:`, backupErr.message);
      }
    }
  }

  console.log('1. 로컬 인트로 화면 진입 및 캡처...');
  await safeNavigate(targetUrl, '');
  await page.screenshot({ path: path.join(outputDir, 'app_scr_1_intro.png') });

  console.log('2. 온보딩 스토리지 데이터 세팅 후 로컬 메인 화면 진입...');
  await page.evaluate(() => {
    localStorage.setItem('pigout_device_id', 'capture-test-device');
    localStorage.setItem('pigout_onboarding_complete', 'true');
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
  await safeNavigate(targetUrl, 'main');
  await page.screenshot({ path: path.join(outputDir, 'app_scr_2_main.png') });

  console.log('3. 로컬 약 관리 페이지 진입 및 캡처...');
  await safeNavigate(targetUrl, 'medicine');
  await page.screenshot({ path: path.join(outputDir, 'app_scr_3_medicine.png') });

  console.log('4. 로컬 음식 촬영 및 분석 시작 시뮬레이션...');
  await safeNavigate(targetUrl, 'main');
  
  const fileInputs = await page.$$('input[type="file"]');
  console.log(`Found ${fileInputs.length} file inputs on Main page.`);
  if (fileInputs.length > 0) {
    await fileInputs[0].uploadFile(testFoodPath);
    console.log('Food image uploaded.');
    
    // 업로드 후 로딩 및 음식 확인 화면(/food/confirm) 이동 대기
    await new Promise(r => setTimeout(r, 8000));
    await page.screenshot({ path: path.join(outputDir, 'app_scr_4_food_quick.png') }); // 음식 확인 화면 캡처

    // "분석하기" 버튼 클릭하여 결과(/food/quick-result)로 이동
    const buttons = await page.$$('button');
    let analyzeBtn = null;
    for (const btn of buttons) {
      const text = await page.evaluate(el => el.textContent, btn);
      if (text.includes('분석') || text.includes('시작') || text.includes('확인')) {
        analyzeBtn = btn;
        break;
      }
    }
    if (analyzeBtn) {
      await analyzeBtn.click();
      console.log('Clicked analyze button.');
      await new Promise(r => setTimeout(r, 14000)); // 분석 로딩 및 결과 대기
      await page.screenshot({ path: path.join(outputDir, 'app_scr_5_food_detail.png') }); // 음식 상세 분석 결과 캡처
    }
  }

  console.log('6. 로컬 약 상호작용 분석 화면 시뮬레이션...');
  await safeNavigate(targetUrl, 'medicine/analysis');
  await page.screenshot({ path: path.join(outputDir, 'app_scr_6_interaction.png') });

  console.log('7. 로컬 약 퀵분석 결과 화면 시뮬레이션...');
  await safeNavigate(targetUrl, 'medicine');
  const medFileInputs = await page.$$('input[type="file"]');
  if (medFileInputs.length > 0) {
    await medFileInputs[0].uploadFile(testPillPath);
    console.log('Pill image uploaded.');
    await new Promise(r => setTimeout(r, 10000)); // 분석 대기
    await page.screenshot({ path: path.join(outputDir, 'app_scr_7_med_quick.png') }); // 결과 캡처
  }

  await browser.close();
  console.log('All screenshots captured!');
})();
