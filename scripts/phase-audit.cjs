const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const base = process.env.NOLA_TEST_URL || pathToFileURL(path.resolve(__dirname,'../index.html')).href;
const place = '#place/mueang/attractions/1';
const routes = ['home','explore','district/mueang','category/khuan-khanun/attractions','place/mueang/attractions/1','map','planner','wishlist','route','budget','districts','passport','weather','concierge'];

(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce',timezoneId:'America/Los_Angeles',acceptDownloads:true});
    page.setDefaultTimeout(10000);
    const errors=[], localFailures=[], externalErrors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{
      if(message.type()!=='error')return;
      const origin=message.location().url;
      (origin.startsWith('https://') ? externalErrors : errors).push(message.text());
    });
    page.on('requestfailed',request=>{
      if(!request.url().startsWith('https://') && !/ERR_ABORTED/.test(request.failure().errorText))localFailures.push(request.url());
    });
    page.on('response',response=>{
      if(response.status()>=400 && response.url().startsWith(base.split('/index.html')[0]))localFailures.push(response.url());
    });
    const go=async hash=>{
      await page.goto(base+hash,{waitUntil:'domcontentloaded',timeout:30000});
      await page.locator('h1').first().waitFor();
    };
    const button=name=>page.getByRole('button',{name,exact:true});
    const press=async locator=>{await locator.focus();await page.keyboard.press('Enter');};
    const focused=locator=>locator.evaluate(el=>el===document.activeElement);

    await go('#home');
    const data=await page.evaluate(()=>{
      const D=window.PHATTHALUNG_DATA, keys=new Set(), issues=[];
      let total=0,coordinates=0;
      for(const district of D.districts){
        for(const [category,places] of Object.entries(D.places[district.id]||{})){
          for(const record of places){
            total++;
            const key='#place/'+district.id+'/'+category+'/'+record.id;
            if(!window.TravelCore.validId(key)||!record.name||keys.has(key)||'rating' in record)issues.push(key);
            keys.add(key);
            const ref=window.TourismMap.reference({...record,districtId:district.id,categoryId:category});
            if(ref){coordinates++; if(!ref.source||ref.point.some(n=>!Number.isFinite(n)))issues.push(key);}
          }
        }
      }
      return {total,coordinates,districts:D.districts.length,issues};
    });
    assert.deepEqual(data.issues,[]);
    assert.equal(data.coordinates,3);
    assert.equal(data.districts,11);
    const menu=page.locator('.primary-menu summary');
    await press(menu);
    const music=page.locator('.mobile-navigation[open] .nav__music');
    await press(music);
    await page.locator('.mobile-navigation[open] .nav__music[aria-pressed="true"]').waitFor();
    await press(music);
    await page.locator('.mobile-navigation[open] .nav__music[aria-pressed="false"]').waitFor();
    await page.keyboard.press('Escape');
    await press(button('เลื่อนไปยังเริ่มต้นการเดินทาง'));
    assert(await focused(page.locator('#introTransition h2')));
    await press(menu);
    await page.locator('.mobile-navigation[open]').waitFor();
    for(let i=0;i<14;i++){
      await page.keyboard.press(i%2?'Shift+Tab':'Tab');
      assert(await page.evaluate(()=>!!document.activeElement.closest('.mobile-navigation')));
    }
    await page.keyboard.press('Escape');
    assert(await focused(menu));
    await press(menu);
    await page.locator('.mobile-navigation[open]').waitFor();
    await press(page.locator('.mobile-navigation a[href="#explore/all/attractions"]'));
    await page.waitForURL(url=>url.hash==='#explore/all/attractions');
    assert(await focused(page.locator('#catalog-page h1')));
    await page.goBack();
    assert.equal(new URL(page.url()).hash,'#home');
    const toggle=page.locator('.lang-toggle-btn');
    await press(toggle);
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    assert(await focused(toggle));
    await press(toggle);

    await press(page.locator('#introPosters [data-intro-action="explore"]'));
    await page.waitForURL(url=>url.hash==='#explore');
    await go('#home');
    const heroSearch=page.locator('.hero-search input');
    await heroSearch.fill('ทะเลน้อย');
    await page.keyboard.press('Enter');
    await page.waitForURL(url=>url.hash==='#explore');
    assert.equal(await page.locator('#place-search').inputValue(),'ทะเลน้อย');
    await press(page.locator('.discovery__filter-details summary'));
    await press(button('ล้างตัวกรอง'));
    assert.equal(await page.locator('#place-search').inputValue(),'');
    const visibleBefore=await page.locator('.discovery__results li').count();
    await press(button('แสดงเพิ่มเติม'));
    assert(await page.locator('.discovery__results li').count()>visibleBefore);
    await press(button('ที่พัก'));
    assert.equal(await button('ที่พัก').getAttribute('aria-pressed'),'true');
    await page.locator('.discovery__district').selectOption('khuan-khanun');
    assert(await page.locator('.discovery__results li').count()>0);
    await press(button('ล้างตัวกรอง'));
    await page.locator('#place-search').fill('ภูเขาเจียก');
    const result = page.locator('.discovery__results a[href="#place/mueang/attractions/2"]');
    await press(result);
    await press(button('กลับผลค้นหา'));
    await page.waitForURL(url=>url.hash==='#explore');
    assert.equal(await page.locator('#place-search').inputValue(),'ภูเขาเจียก');
    await page.waitForFunction(()=>document.activeElement?.hash==='#place/mueang/attractions/2');

    await go('#planner');
    await press(page.locator('.planner-intro [data-intro-action="plan"]'));
    const wizard=page.locator('#tripWizard'), next=wizard.locator('.wizard-navigation button').last();
    const date=await wizard.locator('input[type=date]').inputValue();
    assert.equal(date,await page.evaluate(()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bangkok'}).format()));
    await press(wizard.locator('[data-days="2"]'));
    await press(next);
    await press(wizard.locator('.wizard-navigation button').first());
    assert.equal(await wizard.locator('[data-days="2"]').getAttribute('aria-pressed'),'true');
    await press(next);
    await press(wizard.locator('[data-theme="culture"]'));
    await press(next);
    await press(wizard.locator('[data-travel="friends"]'));
    await wizard.locator('select').selectOption('motorcycle');
    await press(page.locator('#tripGenerate'));
    await page.locator('#travelDashboard.is-open .dash-stop').first().waitFor();
    assert.equal(await page.locator('#travelDashboard .dash-day').count(),2);
    await press(page.locator('.dash-save'));
    const trip=await page.evaluate(()=>JSON.parse(localStorage.getItem('phatthalung_saved_route')));
    assert.equal(trip.startDate.slice(0,10),new Date(date+'T00:00:00+07:00').toISOString().slice(0,10));
    assert.equal(trip.prefs.budget,null);
    await page.keyboard.press('Escape');
    assert(await focused(page.locator('.planner-intro [data-intro-action="plan"]')));
    await press(page.locator('.planner-restore'));
    await page.locator('#travelDashboard.is-open').waitFor();
    await press(page.locator('.dash-sync-map'));
    assert.equal(new URL(page.url()).hash,'#map/itinerary');
    await page.reload({waitUntil:'domcontentloaded'});
    await page.getByText(/จาก \d+ จุดแวะที่มีพิกัดอ้างอิง/).waitFor();
    await press(page.getByRole('link',{name:'ดูหมุดทั้งหมด',exact:true}));

    await go('#map');
    await page.locator('.leaflet-container').waitFor();
    await page.getByRole('searchbox').fill('ถ้ำ');
    assert.equal(await page.locator('.tourism-map-results li').count(),1);
    await page.getByRole('searchbox').clear();
    await page.locator('.tourism-map-filters select').selectOption('khuan-khanun');
    assert.equal(await page.locator('.tourism-map-results li').count(),1);
    await press(page.locator('.tourism-map-results').getByRole('button',{name:'ทะเลน้อย',exact:true}));
    await page.locator('.leaflet-popup').waitFor();
    await press(page.locator('.leaflet-popup [data-bookmark]'));
    assert.equal(await page.locator('.leaflet-popup [data-bookmark]').getAttribute('aria-pressed'),'true');
    await press(page.locator('.leaflet-popup button').filter({hasText:'เพิ่มเข้าแผนเที่ยว'}));
    await page.locator('#tripPlannerPanel.is-open').waitFor();
    await page.keyboard.press('Escape');
    await press(button('แผนที่เต็มจอ'));
    await page.locator('.tourism-map-fullscreen[open]').waitFor();
    await page.keyboard.press('Escape');
    assert(await focused(button('แผนที่เต็มจอ')));

    await go('#wishlist');
    await page.getByRole('searchbox').fill('not found');
    await page.getByText('ไม่พบรายการที่ตรงกัน',{exact:true}).waitFor();
    await page.getByRole('searchbox').clear();
    await press(button('นำออก'));
    assert(await focused(button('เลิกทำ')));
    await press(button('เลิกทำ'));
    assert.equal(await page.locator('.travel-list article').count(),1);
    await go(place);
    await press(button('เพิ่มในเส้นทางถนน'));
    await press(button('ทำเครื่องหมายว่าไปแล้ว'));
    await press(button('กลับหน้าหมวด'));
    assert.equal(new URL(page.url()).hash,'#category/mueang/attractions');
    await go('#passport');
    await page.getByText('ไปแล้ว 1 แห่งในคู่มือ',{exact:true}).waitFor();
    const downloading=page.waitForEvent('download');
    await press(button('ส่งออกพาสปอร์ต'));
    const download=await downloading;
    assert.equal(download.suggestedFilename(),'nolatalung-passport.json');
    const exported=JSON.parse(await require('node:fs/promises').readFile(await download.path(),'utf8'));
    assert.deepEqual(exported.visited,[place]);
    assert(Number.isFinite(Date.parse(exported.visitDates[place])));
    await press(page.getByText('ล้างข้อมูลพาสปอร์ต',{exact:true}));
    await press(button('ยืนยันการล้าง'));
    await page.getByText('ไปแล้ว 0 แห่งในคู่มือ',{exact:true}).waitFor();

    await go('#route');
    await press(button('นำเข้าจุดแวะจากแผนที่บันทึก'));
    assert(await page.locator('[data-route-stop]').count()>1);
    const initial=await page.locator('[data-route-stop]').first().getAttribute('data-route-stop');
    await press(page.getByRole('button',{name:'เลื่อนลง',exact:true}).first());
    assert.equal(await page.locator('[data-route-stop]').nth(1).getAttribute('data-route-stop'),initial);
    await press(page.getByRole('button',{name:'นำออก',exact:true}).first());
    await page.locator('.travel-workspace select').nth(1).selectOption('bike');
    await go('#budget');
    await press(button('ใช้ระยะทางจากเส้นทางล่าสุด'));
    await page.getByText('ยังไม่มีระยะทางรถยนต์ที่คำนวณไว้').waitFor();
    await page.locator('.travel-workspace select').selectOption('manual');
    await page.getByLabel('ค่าเดินทางรวม',{exact:true}).fill('200');
    await press(page.locator('.travel-summary summary'));
    await page.getByText('เดินทาง · ฿200',{exact:true}).waitFor();
    await press(button('บันทึกงบในแผน'));
    await press(button('ล้างค่า'));
    await press(button('ยืนยันล้างค่า'));
    assert.equal(await page.locator('.travel-workspace select').inputValue(),'fuel');

    await go('#districts');
    await page.locator('.travel-map path.leaflet-interactive').first().waitFor();
    const geo=await page.evaluate(()=>NolaDistrictBoundaries.features.map(f=>[f.properties.district,f.geometry.type]));
    assert.equal(new Set(geo.map(g=>g[0])).size,11);
    assert(geo.every(g=>['Polygon','MultiPolygon'].includes(g[1])));
    await page.locator('.travel-workspace select').selectOption('mueang');
    assert(await page.getByRole('link',{name:'ดูสถานที่ทั้งหมดในอำเภอ'}).isVisible());

    await go('#concierge');
    await page.locator('.travel-workspace input').fill('zzzzz-unknown');
    await page.keyboard.press('Enter');
    await page.getByText(/ไม่พบจุดหมายที่ตรงกัน/).waitFor();
    await press(button('อยากเที่ยวธรรมชาติ'));
    await press(button('ค้นหาทะเลน้อย'));
    await page.locator('.travel-chat-reply').last().getByRole('link',{name:'ทะเลน้อย',exact:true}).waitFor();
    await press(button('ลองคำถามล่าสุดอีกครั้ง'));
    await page.locator('.travel-chat-reply').nth(3).waitFor();
    assert.equal(await page.locator('.travel-chat-reply').count(),4);
    await press(button('ล้างบทสนทนา'));
    assert.equal(await page.locator('.travel-chat-reply').count(),0);
    assert(await focused(page.locator('.travel-workspace input')));
    await press(page.locator('.travel-tool-picker summary'));
    await press(page.locator('.travel-tool-picker a[href="#wishlist"]'));
    await page.waitForURL(url=>url.hash==='#wishlist');

    for(const width of [320,360,390,768,1024,1440,1920]){
      await page.setViewportSize({width,height:900});
      for(const route of routes){
        await go('#'+route);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),route+' overflows at '+width);
        if(width<=390&&route==='budget')assert(!await page.locator('#musicToggleBtn').isVisible(),'floating music control is visible at '+width);
      }
    }
    assert.deepEqual(localFailures,[]);
    assert.deepEqual(errors,[]);
    console.log('Catalog: '+data.total+' valid, unique destinations; 3 sourced pins; 11 polygons.');
    console.log('Interaction, keyboard, export, state, '+(routes.length*7)+' viewport/route combinations and local resource/console checks passed.');
    console.log('External console errors: '+JSON.stringify([...new Set(externalErrors)]));
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
