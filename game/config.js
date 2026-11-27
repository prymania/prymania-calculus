// ตั้งค่าการเชื่อมต่อ Supabase (ดูวิธีหาค่าใน SETUP-zorg-game.md ขั้นที่ 3)
// publishable key เปิดเผยในเว็บได้ เพราะทุกตารางล็อกด้วย RLS และทำได้แค่ผ่านฟังก์ชันที่เช็กสิทธิ์
// ถ้ายังไม่ได้ใส่ค่า เกมจะเปิดเป็น "โหมดซ้อม" อัตโนมัติ
window.ZORG_CONFIG = {
  SUPABASE_URL: "https://mvndyuytyvjfwsybmmun.supabase.co",
  SUPABASE_KEY: "sb_publishable_A6IOQeM1GV1We8VOYRx_aw_DL9BG9zJ",
  ROOM: "calc",
};
