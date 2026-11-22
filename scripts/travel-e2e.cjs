const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const base=pathToFileURL(path.resolve(__dirname,'../index.html')).href;
const a='#place/mueang/attractions/1', b='#place/khuan-khanun/attractions/1', c='#place/mueang/attractions/3';

(async()=>{
  const browser=await chromium.launch();
  try {
    const page=await browser.newPage({viewport:{width:375,height:850},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const goto=async hash=>{await page.goto(base+hash);await page.locator('#catalog-page h1').waitFor();};
    await goto('#explore');
    await page.locator('#place-search').fill('ภูเขาอกทะลุ');
    await page.locator('[data-bookmark="'+a+'"]').click();
    await goto('#wishlist');
    await page.locator('.travel-card a[href="'+a+'"]').waitFor();
    await page.getByRole('button',{name:'เพิ่มในเส้นทาง',exact:true}).click();
    await goto('#route');
    const picker=page.locator('.travel-workspace select').first();
    for(const key of [b,c]){
      await picker.selectOption(key);
      await page.getByRole('button',{name:'เพิ่มจุดแวะ',exact:true}).click();
    }
    let fail=true;
    await page.route('https://routing.openstreetmap.de/**',route=>{
      if(fail)return route.fulfill({status:503,body:'unavailable'});
      const url=route.request().url();
      assert(url.includes('100.123801,7.776695'));
      assert(!url.includes('100.15299,7.78323'));
      if(url.includes('/table/'))return route.fulfill({json:{code:'Ok',durations:[[0,90,12],[90,0,55],[12,55,0]]}});
      const coordinates=[[100.091667,7.625],[100.080194,7.620306],[100.123801,7.776695]];
      return route.fulfill({json:{code:'Ok',waypoints:coordinates.map(location=>({location,distance:0})),routes:[{distance:36000,duration:2400,geometry:{type:'LineString',coordinates}}]}});
    });
    await page.getByRole('button',{name:'คำนวณเส้นทางรถยนต์',exact:true}).click();
    await page.getByText(/บริการเส้นทางไม่ตอบกลับ/).waitFor();
    assert.equal(await page.locator('.travel-stops li').count(),3);
    fail=false;
    await page.getByRole('button',{name:'จัดลำดับให้เดินทางน้อยลง',exact:true}).click();
    await page.getByText('36.0 km · 40 นาทีบนถนน').waitFor();
    assert(new URL(await page.getByRole('link',{name:'เปิดจุดบนถนนใน Google Maps'}).getAttribute('href')).searchParams.get('destination')==='7.776695,100.123801');
    assert.equal(await page.locator('.travel-stops li').nth(1).locator('a').getAttribute('href'),c);
    await page.getByRole('button',{name:'ดูหมุด',exact:true}).nth(1).click();
    assert.equal(await page.locator('.travel-card--selected').getAttribute('data-route-stop'),c);
    assert.equal(await page.locator('.route-number--selected').textContent(),'2');
    await page.getByRole('button',{name:'เปิดแผนที่เต็มจอ',exact:true}).click();
    await page.getByRole('dialog').locator('summary').click();
    assert.equal(await page.getByRole('dialog').locator('li').count(),3);
    await page.keyboard.press('Escape');
    assert(await page.getByRole('button',{name:'เปิดแผนที่เต็มจอ',exact:true}).evaluate(el=>el===document.activeElement));
    await goto('#budget');
    assert.equal(await page.getByLabel('ระยะทาง (กม.)',{exact:true}).inputValue(),'36');
    await page.getByLabel('อัตราสิ้นเปลือง (กม./ลิตร)').fill('12');
    await page.getByLabel('ราคาน้ำมัน (บาท/ลิตร)').fill('35');
    await page.getByRole('button',{name:'บันทึกงบในแผน',exact:true}).click();
    await page.reload();
    assert.equal(await page.getByLabel('ราคาน้ำมัน (บาท/ลิตร)').inputValue(),'35');
    assert.match(await page.locator('.travel-summary').innerText(),/฿105/);
    await page.goto(base+a);
    await page.getByRole('button',{name:'ทำเครื่องหมายว่าไปแล้ว',exact:true}).click();
    await goto('#passport');
    await page.getByText('ไปแล้ว 1 แห่งในคู่มือ').waitFor();
    await goto('#districts');
    await page.locator('.travel-map path.leaflet-interactive').first().waitFor();
    assert.equal(await page.evaluate(()=>window.NolaDistrictBoundaries.features.length),11);
    await page.locator('.travel-workspace select').selectOption('khuan-khanun');
    await page.getByRole('link',{name:'ดูสถานที่ทั้งหมดในอำเภอ',exact:true}).click();
    assert.equal(await page.locator('.discovery__district').inputValue(),'khuan-khanun');
    await goto('#concierge');
    await page.getByRole('button',{name:'ค้นหาทะเลน้อย',exact:true}).click();
    await page.locator('.travel-chat-reply a[href="'+b+'"]').waitFor();
    await page.locator('.travel-chat-reply a[href="'+b+'"]').locator('xpath=ancestor::article').getByRole('button',{name:'เพิ่มเข้าแผนเที่ยว',exact:true}).click();
    await page.locator('#tripPlannerPanel.is-open').waitFor();
    await page.keyboard.press('Escape');
    await goto('#weather');
    await page.route('https://api.open-meteo.com/**',route=>route.fulfill({status:503,body:'unavailable'}));
    await page.getByRole('button',{name:'ดูพยากรณ์',exact:true}).click();
    await page.getByText(/โหลดพยากรณ์ไม่ได้/).waitFor();
    await page.unroute('https://api.open-meteo.com/**');
    await page.route('https://api.open-meteo.com/**',route=>route.fulfill({json:{daily:{time:['2026-11-07'],temperature_2m_min:[23],temperature_2m_max:[29],precipitation_probability_max:[80],precipitation_sum:[12],wind_speed_10m_max:[10]}}}));
    await page.evaluate(()=>localStorage.setItem('phatthalung_saved_route',JSON.stringify({
      startDate:'2026-11-07T00:00:00+07:00',days:[{stops:[{place:{id:1,districtId:'khuan-khanun',categoryId:'attractions',tags:['nature']}}]}],prefs:{}
    })));
    await page.reload();
    await page.locator('.travel-workspace select').first().selectOption(b);
    await page.getByRole('button',{name:'ดูพยากรณ์',exact:true}).click();
    await page.getByText(/ฝนมีโอกาสสูง/).waitFor();
    const replacement=page.getByLabel('จุดทดแทนที่คุณเลือก',{exact:true});
    await replacement.selectOption({index:1});
    const newKey=await replacement.inputValue();
    assert(!newKey.endsWith('/undefined'));
    await page.getByRole('button',{name:'ใช้แทนจุดเที่ยวกลางแจ้ง',exact:true}).click();
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('nolatalung_travel_v1')).distance),null);
    assert((await page.evaluate(()=>JSON.parse(localStorage.getItem('nolatalung_travel_v1')).stops)).includes(newKey));
    await goto('#budget');
    assert.equal(await page.getByLabel('ระยะทาง (กม.)',{exact:true}).inputValue(),'');
    await goto('#planner');
    await page.locator('.planner-restore').click();
    await page.locator('#travelDashboard.is-open .dash-stop').waitFor();
    await page.keyboard.press('Escape');
    for(const width of [320,375,430,768,1024,1440,1920]){
      await page.setViewportSize({width,height:900});
      for(const hash of ['#wishlist','#route','#budget','#districts','#passport','#concierge','#weather']){
        await goto(hash);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),hash+' at '+width);
      }
    }
    assert.deepEqual(errors,[]);
    console.log('Travel workflow, failure recovery and 7-width overflow checks passed.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
