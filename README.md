# Noratalung

เว็บไซต์ท่องเที่ยวจังหวัดพัทลุง รองรับภาษาไทยและอังกฤษ สำรวจ 11 อำเภอ ค้นหาสถานที่ ร้านอาหารและที่พัก บันทึกรายการโปรด และวางแผนเที่ยว

## เปิดเว็บไซต์

เว็บไซต์เป็น HTML/CSS/JavaScript แบบ static ไม่ต้อง build และไม่มี backend ที่ต้องติดตั้ง เปิด `index.html` หรือใช้ HTTP server:

```sh
python -m http.server 8000
```

แล้วเปิด `http://localhost:8000/` รองรับการ deploy จากรากของ repository เช่น Vercel โดยเลือก framework เป็น Other และไม่ระบุ build command

## โครงสร้างหลัก

- `index.html`: หน้าเว็บ การนำทาง และโครงสร้างหน้า
- `destinations.js`, `data-enhancements.js`: ข้อมูลสถานที่
- `destination-media.js`, `destination-image-data.js`, `destination-image-manifest.json`: ภาพ responsive เครดิต และสถานะการตรวจภาพ
- `phatthalung-edit.css` และไฟล์ CSS อื่น: การออกแบบและ responsive
- `travel-core.js`, `travel-services.js`, `travel-workspace.js`: เส้นทาง งบประมาณ และเครื่องมือเที่ยว
- `tourism-map.js`, `pixel-map.js`, `district-boundaries.js`: แผนที่
- รูปภาพ ฟอนต์ และเสียงที่ราก repository: ไฟล์สื่อสำหรับใช้งานเว็บ
- `scripts/`: เครื่องมือเตรียม deploy ตรวจข้อมูลภาพ และทดสอบ

## ตรวจสอบและเตรียม deploy

```sh
npm ci
npx playwright install chromium
node --test scripts/travel-unit.test.cjs
node scripts/travel-e2e.cjs
node scripts/phase-audit.cjs
node scripts/deploy.js ../nolatalung-deploy
```

คำสั่ง deploy คัดลอกไฟล์ไปโฟลเดอร์ปลายทางเท่านั้น ไม่ push GitHub หรือเผยแพร่เว็บไซต์เอง

## สถานะข้อมูลและภาพ

ชุดข้อมูลปัจจุบันมี 195 รายการ แสดงภาพ 183 รายการ อีก 12 รายการพักภาพไว้ระหว่างคัดภาพตรงสถานที่ที่ไม่เห็นใบหน้าคน ภาพที่แสดง 43 รายการยังมีป้ายรอยืนยันว่าเป็นสถานที่เดียวกับรายการ การ์ดสำรวจอำเภอทั้ง 11 อำเภอใช้ภาพสถานที่ในอำเภอนั้นและไม่ใช้ภาพในกลุ่มรอยืนยัน

เครดิตและแหล่งภาพแสดงในเว็บที่ `#photos` และบันทึกใน manifest กับ `IMAGE-COVERAGE.md` การใส่เครดิตไม่ได้ยืนยันสิทธิ์ใช้ซ้ำ ภาพที่ยังไม่ยืนยันสิทธิ์ระบุ `usageRights: not-confirmed` ส่วนภาพที่มีสัญญาอนุญาตและฟอนต์เก็บข้อมูลสัญญาอนุญาตไว้ด้วย

บริการแผนที่ เส้นทาง และพยากรณ์อากาศต้องใช้อินเทอร์เน็ต ข้อมูลบางรายการยังต้องตรวจสอบเพิ่มเติม ดูรายละเอียดข้อจำกัดใน `IMPLEMENTATION.md`

ไม่ต้องใช้ไฟล์ `.env` หรือ token สำหรับเปิดเว็บไซต์ ไม่ควร commit `node_modules`, ข้อมูลรับรองบัญชี หรือไฟล์ส่วนตัวลง repository
