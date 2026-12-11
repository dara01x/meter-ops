const ICONS = {
  plus: '<path d="M12 5v14M5 12h14"/>', list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>', meter: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8 8h8M8 12h5"/><circle cx="15" cy="16" r="1.5"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>', cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  send: '<path d="M4 12l16-8-6 16-3-7z"/>', check: '<path d="M5 12l5 5 9-10"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  undo: '<path d="M9 7L4 12l5 5"/><path d="M4 12h11a5 5 0 0 1 0 10h-2"/>', chevl: '<path d="M15 5l-7 7 7 7"/>', chevr: '<path d="M9 5l7 7-7 7"/>',
  dl: '<path d="M12 4v11M7 10l5 5 5-5"/><path d="M5 20h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>',
  cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9v.01M18 15v.01"/>', phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>'
};
const ic = (k) => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;
const fmt = (n) => n.toLocaleString('en-US');
const ar = () => S.lang === 'ar';
const iqd = (n) => `<bdi dir="ltr">${fmt(n)}</bdi> ${ar() ? 'د.ع' : 'IQD'}`;
const d8 = (s) => `<bdi dir="ltr">${s}</bdi>`;

// Sample customers (made up). plan: 1 full, 2, 3. paid = instalments paid. due = next due date, late = days overdue.
const PLAN = { 1: [462500], 2: [231250, 231250], 3: [154000, 154000, 154000] };
const ROWS = [
  ['INS-0231', 'زينب عباس جاسم', 'Zainab Abbas Jasim', '0770 412 8831', '14566876232', '01', 2, 1, '11/01/2027', 0, '11/12/2026'],
  ['INS-0228', 'مصطفى حميد ناصر', 'Mustafa Hameed Nasser', '0781 220 4410', '14566876118', '02', 3, 1, '28/11/2026', 13, '28/10/2026'],
  ['INS-0219', 'علي جبار محمد', 'Ali Jabbar Mohammed', '0750 903 1276', '14566875907', '01', 1, 1, '', 0, '20/10/2026'],
  ['INS-0214', 'حسين كاظم علي', 'Hussein Kadhim Ali', '0772 655 0193', '14566875851', '03', 2, 2, '', 0, '14/10/2026'],
  ['INS-0207', 'فاطمة ستار حسن', 'Fatima Sattar Hasan', '0790 118 7724', '14566875702', '02', 3, 2, '03/01/2027', 0, '03/11/2026'],
  ['INS-0203', 'عمار رزاق جواد', 'Ammar Razzaq Jawad', '0771 840 3365', '14566875644', '03', 2, 1, '02/12/2026', 9, '02/11/2026'],
  ['INS-0199', 'سجى نبيل كريم', 'Saja Nabeel Kareem', '0782 507 9918', '14566875590', '01', 3, 1, '25/12/2026', 0, '25/11/2026'],
  ['INS-0195', 'كرار فاضل عباس', 'Karrar Fadhil Abbas', '0751 366 2047', '14566875512', '02', 1, 1, '', 0, '19/09/2026']
];
const paidOf = (r) => PLAN[r[6]].slice(0, r[7]).reduce((a, b) => a + b, 0);
const leftOf = (r) => PLAN[r[6]].slice(r[7]).reduce((a, b) => a + b, 0);
const stOf = (r) => (leftOf(r) === 0 ? 'paid' : r[9] ? 'late' : 'owe');

const T = {
 ar: {
  brand: 'نوافذ الإعمار · الاستمارة المصغّرة', title: 'دفعات التجاوزات',
  lead: 'المشرف يعلّم المشترك «تجاوز» في الاستمارة، ويختار الدفع كاملاً أو بدفعتين أو ثلاث، ويستلم الدفعة الأولى عند التركيب. الباقي يتابعه موظف واحد في صفحة الدفعات. هذه السجلات لا تذهب لمراجعة عمر.',
  sc: { form: '1 · الاستمارة', sent: '2 · بعد الإرسال', pay: '3 · صفحة الدفعات', rec: '4 · تسجيل دفعة', mob: '5 · الدفعات على الهاتف' },
  app: 'تركيب العدادات الذكية', lang: 'English', out: 'خروج', newInst: 'تركيب جديد', mineTab: 'سجلاتي', payTab: 'الدفعات',
  sup: 'أحمد كريم · مشرف', officer: 'سارة محمود · مسؤولة الدفعات',
  s1: 'المشترك والموقع', s2: 'العداد', s3: 'الدفع', encT: 'مشترك تجاوز', encS: 'بدون رقم حساب · يدفع ثمن العداد', team: 'فريق التركيب', tech: 'اسم الفني',
  acc: 'رقم حساب المشترك', opt: 'اختياري', cname: 'اسم المشترك', phone: 'رقم هاتف المشترك', phoneH: '11 رقماً تبدأ بـ 07', area: 'الموقع / المنطقة',
  newSerial: 'الرقم التسلسلي للعداد الجديد', mtype: 'نوع العداد', single: 'أحادي الطور', three: 'ثلاثي الطور', ct: 'عداد CT',
  plan: 'طريقة الدفع', p1: 'كامل', p2: 'دفعتان', p3: '3 دفعات', each: 'لكل دفعة', sched: 'جدول الدفع',
  nowLbl: 'تُستلم الآن', laterLbl: 'يتابعها مسؤول الدفعات', got: 'استلمت الدفعة الأولى من المشترك', rcpt: 'رقم الوصل', more: 'الموقع والصور والملاحظات كما هي الآن',
  ready: 'جاهز للإرسال', submit: 'إرسال التركيب',
  sentMsg: 'تم الحفظ برقم INS-0231 · سُجّلت الدفعة الأولى', pending: 'قيد المراجعة', approved: 'مقبول', returned: 'معاد', enc: 'تجاوز',
  paidW: 'مدفوع', leftW: 'متبقٍ', nextW: 'القادمة', all: 'الكل', owe: 'عليه أقساط', late: 'متأخر', paid: 'مسدد بالكامل', received: 'المستلم', remain: 'المتبقي',
  search: 'بحث بالاسم أو الهاتف أو رقم العداد أو رقم التركيب...', allTeams: 'كل الفرق', allPlans: 'كل طرق الدفع', export: 'تصدير إلى Excel',
  cols: ['رقم التركيب', 'المشترك', 'الهاتف', 'رقم العداد', 'الطريقة', 'مدفوع', 'متبقٍ', 'القادمة', 'الحالة'],
  teamW: 'فريق', lateD: (n) => `متأخر ${n} يوماً`, inst: 'الدفعات', instN: (i, n) => `الدفعة ${i} من ${n}`, atInstall: 'استُلمت عند التركيب · سامر (مشرف فريق 02)',
  dueOn: 'تستحق', paidOn: 'دُفعت', record: (a) => `تسجيل دفعة ${a}`, photos: 'صور التركيب', details: 'التفاصيل', instDate: 'تاريخ التركيب', call: 'اتصال',
  hist: 'السجل', histL: ['28/10/2026 · سامر · أُنشئ مع التركيب · الدفعة 1 مستلمة'],
  recT: 'تسجيل الدفعة 2 من 3', recS: 'مصطفى حميد ناصر · INS-0228', amount: 'المبلغ', fixed: 'مبلغ الدفعة ثابت', date: 'تاريخ الاستلام', today: 'اليوم', note: 'ملاحظة',
  after: 'بعد الحفظ: يبقى 154,000 د.ع تستحق 28/12/2026.', save: 'حفظ الدفعة', cancel: 'إلغاء', of: 'من',
  side: {
   form: ['الاستمارة', 'مفتاح «مشترك تجاوز» في أول القسم 1. عند تشغيله يصبح رقم الحساب اختيارياً، ويصبح اسم المشترك ورقم هاتفه إلزاميين.', 'يظهر قسم جديد «الدفع»: كامل، دفعتان أو 3 دفعات، مع جدول الدفع وتواريخه.', 'المشرف يؤكّد أنه استلم الدفعة الأولى (أو المبلغ كاملاً)، ورقم الوصل اختياري.', 'رقم العداد هو الرقم التسلسلي للعداد الجديد الموجود في الاستمارة، فلا يُكتب مرتين.', 'الهاتف يفتح لوحة الأرقام ويُقبل فقط 11 رقماً تبدأ بـ 07.'],
   sent: ['بعد الإرسال', 'رسالة تؤكد الرقم والدفعة المستلمة.', 'في «سجلاتي» يظهر السجل بشارة «تجاوز» بدل «قيد المراجعة»، مع المدفوع والمتبقي.', 'لا يذهب إلى صفحة عمر للمراجعة.'],
   pay: ['صفحة الدفعات (كمبيوتر)', 'صلاحية جديدة «مسؤول الدفعات» تُعطى لموظف واحد. ترى هذه الصفحة فقط.', 'أرقام سريعة: الكل، عليهم أقساط، متأخر، مسدد بالكامل، مع المبلغ المستلم والمتبقي.', 'بحث بالاسم أو الهاتف أو رقم العداد أو رقم التركيب، وتصفية بالفريق وطريقة الدفع، وتصدير إلى Excel.', 'المتأخر بالأحمر مع عدد الأيام. اللوحة الجانبية فيها الدفعات وزر التسجيل والهاتف وصور التركيب.'],
   rec: ['تسجيل دفعة', 'المبلغ ثابت من الخطة؛ الموظف يختار التاريخ (اليوم افتراضياً) ورقم الوصل والملاحظة.', 'يُحفظ من سجّلها ومتى. الدفعة المسجلة خطأً تُلغى بسبب مكتوب، ويبقى أثرها في السجل.', 'عند تسجيل آخر دفعة يصبح المشترك «مسدد بالكامل».'],
   mob: ['على الهاتف', 'نفس الصفحة كبطاقات؛ المتأخر أولاً عند اختيار «متأخر».', 'الضغط على الرقم يتصل بالمشترك.', 'الضغط على البطاقة يفتح التفاصيل وزر التسجيل.']
  },
  flowT: 'كيف يعمل', flow: ['المشرف يركّب العداد ويشغّل «مشترك تجاوز».', 'يختار طريقة الدفع ويستلم الدفعة الأولى (أو الكل) ويكتب هاتف المشترك.', 'عند الإرسال تُنشأ الدفعات تلقائياً بتواريخها؛ الأولى مستلمة باسم المشرف.', 'السجل لا يدخل مراجعة عمر؛ يظهر في صفحة الدفعات.', 'مسؤول الدفعات يسجّل كل دفعة عند استلامها حتى يكتمل المبلغ.'],
  mineT: 'اخترتُها أنا · علّق إن كانت خطأ', mine: ['<b>الدفعات التالية شهرياً</b>: الثانية بعد شهر من التركيب، والثالثة بعد شهرين.', '<b>مبالغ الخطط في «القوائم»</b> يغيّرها المدير بلا برمجة (الآن: 462,500 · 2 × 231,250 · 3 × 154,000 كما قال العميل).', '<b>اسم المشترك إلزامي</b> للتجاوز، ورقم الحساب اختياري.', '<b>حساب العرض فقط</b> (من ينسخ إلى نظام الشركة) يرى سجلات التجاوز أيضاً، مع شارة «تجاوز»، لأن العداد رُكّب.', '<b>المدير</b> يرى صفحة الدفعات أيضاً.', '<b>لا رسائل SMS</b> ولا طباعة وصولات الآن.'],
  dataT: 'ما يُحفظ', data: ['في سجل التركيب: تجاوز (نعم/لا)، هاتف المشترك، طريقة الدفع.', 'جدول جديد للدفعات: لكل دفعة رقمها ومبلغها وتاريخ استحقاقها، ومن استلمها ومتى، ورقم الوصل، والإلغاء وسببه.', 'صلاحية جديدة payments. القاعدة تتحقق من كل شيء (المبالغ، الهاتف، من يسجّل).', 'إضافات فقط: لا شيء يتغير في السجلات الحالية.'],
  scopeT: 'ليس الآن', scope: ['التطبيق الكامل يأخذ نفس الميزة عند نقل الاستمارة (المرحلة 17).', 'تذكير المشتركين برسائل.'],
  ask: '<b>هل التصميم مناسب؟</b> انظر خاصةً «اخترتُها أنا». بعد موافقتك: قاعدة البيانات بـ Opus، ثم الشاشات بـ Sonnet.',
  sample: 'أسماء وأرقام وهمية.'
 },
 en: {
  brand: 'Nawafith Alemaar · mini form', title: 'Encroachment payments',
  lead: 'The supervisor marks the customer as an encroachment in the form, picks full payment or 2 or 3 instalments, and takes the first payment at installation. One employee follows the rest on a payments page. These records do not go to Omed’s review.',
  sc: { form: '1 · The form', sent: '2 · After sending', pay: '3 · Payments page', rec: '4 · Record a payment', mob: '5 · Payments on a phone' },
  app: 'Smart Meter Installations', lang: 'عربي', out: 'Sign out', newInst: 'New installation', mineTab: 'My records', payTab: 'Payments',
  sup: 'Ahmed Kareem · supervisor', officer: 'Sara Mahmoud · payments officer',
  s1: 'Customer and place', s2: 'The meter', s3: 'Payment', encT: 'Encroachment customer', encS: 'No account number · pays for the meter', team: 'Installation team', tech: 'Technician name',
  acc: 'Customer account number', opt: 'optional', cname: 'Customer name', phone: 'Customer phone number', phoneH: '11 digits starting with 07', area: 'Location / Area',
  newSerial: 'New meter serial number', mtype: 'Meter type', single: 'Single phase', three: 'Three phase', ct: 'CT meter',
  plan: 'How they pay', p1: 'In full', p2: '2 instalments', p3: '3 instalments', each: 'each', sched: 'Payment plan',
  nowLbl: 'Taken now', laterLbl: 'Followed by the payments officer', got: 'I received the first payment from the customer', rcpt: 'Receipt number', more: 'Location, photos and notes as they are now',
  ready: 'Ready to send', submit: 'Submit installation',
  sentMsg: 'Saved as INS-0231 · first payment recorded', pending: 'Pending', approved: 'Approved', returned: 'Returned', enc: 'Encroachment',
  paidW: 'Paid', leftW: 'Left', nextW: 'Next', all: 'All', owe: 'Still owes', late: 'Overdue', paid: 'Paid in full', received: 'Received', remain: 'Left to collect',
  search: 'Search by name, phone, meter or installation number...', allTeams: 'All teams', allPlans: 'All plans', export: 'Export to Excel',
  cols: ['Installation No.', 'Customer', 'Phone', 'Meter number', 'Plan', 'Paid', 'Left', 'Next due', 'Status'],
  teamW: 'Team', lateD: (n) => `${n} days overdue`, inst: 'Instalments', instN: (i, n) => `Instalment ${i} of ${n}`, atInstall: 'Taken at installation · Samer (Team 02 supervisor)',
  dueOn: 'Due', paidOn: 'Paid', record: (a) => `Record payment ${a}`, photos: 'Installation photos', details: 'Details', instDate: 'Installed on', call: 'Call',
  hist: 'History', histL: ['28/10/2026 · Samer · created with the installation · instalment 1 received'],
  recT: 'Record instalment 2 of 3', recS: 'Mustafa Hameed Nasser · INS-0228', amount: 'Amount', fixed: 'The instalment amount is fixed', date: 'Date received', today: 'Today', note: 'Note',
  after: 'After saving: 154,000 IQD left, due 28/12/2026.', save: 'Save payment', cancel: 'Cancel', of: 'of',
  side: {
   form: ['The form', 'An "Encroachment customer" switch at the top of section 1. When on, the account number becomes optional and the customer’s name and phone become required.', 'A new "Payment" section appears: in full, 2 or 3 instalments, with the plan and its dates.', 'The supervisor confirms he received the first payment (or the full amount); the receipt number is optional.', 'The meter number is the new meter serial already in the form, so it is not typed twice.', 'The phone opens the number keypad and accepts only 11 digits starting with 07.'],
   sent: ['After sending', 'A message confirms the number and the payment taken.', 'In "My records" the record shows an "Encroachment" badge instead of "Pending", with paid and left.', 'It does not go to Omed’s review page.'],
   pay: ['Payments page (computer)', 'A new role, "Payments officer", given to one employee. They see only this page.', 'Quick counts: all, still owes, overdue, paid in full, plus the amount received and left to collect.', 'Search by name, phone, meter or installation number; filter by team and plan; export to Excel.', 'Overdue in red with the days. The side panel holds the instalments, the record button, the phone and the installation photos.'],
   rec: ['Record a payment', 'The amount is fixed by the plan; the employee picks the date (today by default), the receipt number and a note.', 'Who recorded it and when is kept. A payment recorded by mistake is cancelled with a written reason, and stays in the history.', 'When the last instalment is recorded the customer becomes "Paid in full".'],
   mob: ['On a phone', 'The same page as cards; overdue first when "Overdue" is picked.', 'Tapping the number calls the customer.', 'Tapping a card opens the details and the record button.']
  },
  flowT: 'How it works', flow: ['The supervisor installs the meter and turns on "Encroachment customer".', 'Picks the plan, takes the first payment (or all of it) and types the customer’s phone.', 'On sending, the instalments are made by themselves with their dates; the first is received in the supervisor’s name.', 'The record skips Omed’s review; it appears on the payments page.', 'The payments officer records each instalment as it is paid until the amount is complete.'],
  mineT: 'Chosen by me · comment if wrong', mine: ['<b>Later instalments monthly</b>: the 2nd one month after installation, the 3rd two months after.', '<b>Plan amounts live in "Lists"</b>, so the admin changes them without code (now: 462,500 · 2 × 231,250 · 3 × 154,000 as the client said).', '<b>The customer’s name is required</b> for encroachment; the account number is optional.', '<b>The view-only account</b> (who copies into the company system) also sees encroachment records, with the badge, because the meter was installed.', '<b>The admin</b> sees the payments page too.', '<b>No SMS</b> and no printed receipts for now.'],
  dataT: 'What is saved', data: ['On the installation: encroachment (yes/no), the customer’s phone, the plan.', 'A new payments table: each instalment’s number, amount, due date, who received it and when, receipt number, and cancelling with its reason.', 'A new role, payments. The database checks everything (amounts, phone, who may record).', 'Additions only: nothing changes in the current records.'],
  scopeT: 'Not now', scope: ['The full app gets the same feature when the form moves (phase 17).', 'Reminder messages to customers.'],
  ask: '<b>Is the design right?</b> Look especially at "Chosen by me". After your OK: the database with Opus, then the screens with Sonnet.',
  sample: 'Made-up names and numbers.'
 }
};
const EXTRA = `
.wrap{background:var(--bg);color:var(--ink);font:15px/1.5 "Poppins","Rudaw",system-ui,sans-serif;min-height:100%}
.P main{padding-bottom:120px}.P .rev{grid-template-columns:1fr}.P .rp{display:none}.P .kp{grid-template-columns:1fr 1fr}
.L .rev{grid-template-columns:minmax(0,1fr) 380px}.L .rp{display:flex;top:12px;max-height:600px}.L .kp{grid-template-columns:repeat(4,1fr)}
.P .modal{align-items:flex-end;padding:0}.P .modal .box{border-radius:24px 24px 0 0}
.L .modal{align-items:center;padding:20px}.L .modal .box{border-radius:22px;max-width:500px}
.hd{position:sticky}
.L main.wide{max-width:none}.L .tbl th,.L .tbl td{padding:9px 8px}.L .hd .in{max-width:none}
.swr{display:flex;align-items:center;gap:12px;border:1.5px solid var(--gold);background:var(--gold1);border-radius:14px;padding:11px 12px;margin:10px 0 2px}
.swr .x{flex:1}.swr b{display:block;font-size:14px}.swr span{font-size:12.5px;color:var(--gold7)}
.tg{width:46px;height:28px;border-radius:999px;background:var(--gold);position:relative;flex:none}
.tg::after{content:"";position:absolute;top:3px;inset-inline-end:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.2)}
.c6{background:var(--gold1);color:var(--gold7)}
.chip.enc{background:var(--gold1);color:var(--gold7)}.chip.owe{background:var(--bluebg);color:var(--blue)}.chip.late{background:var(--badbg);color:var(--bad)}.chip.paid{background:var(--okbg);color:var(--ok)}
.opts label{flex-direction:column;gap:0}.opts small{font-weight:400;font-size:11.5px;color:var(--soft)}
.ins{display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:12px;padding:9px 11px;margin-top:6px;background:#fff}
.ins .n{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:12px;font-weight:700;background:#f4f6fa;flex:none}
.ins.now .n{background:var(--gold);color:var(--navy)}.ins.done .n{background:var(--okbg);color:var(--ok)}.ins.late{border-color:#f3c1bd;background:var(--badbg)}.ins.late .n{background:#fff;color:var(--bad)}
.ins .x{flex:1;min-width:0}.ins b{display:block;font-size:13.5px}.ins span{font-size:12px;color:var(--soft)}.ins .a{font-weight:600;font-size:13.5px;white-space:nowrap}
.ck{display:flex;gap:10px;align-items:center;margin-top:12px;font-weight:600;color:var(--ink);font-size:14px;border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:#fff}
.ck i{width:22px;height:22px;border-radius:6px;background:var(--navy);color:#fff;display:grid;place-items:center;flex:none;font-style:normal;font-size:13px}
.money{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px}.money div{background:#fff;border:1px solid var(--line);border-radius:14px;padding:10px 14px;box-shadow:var(--shadow)}
.money span{font-size:12px;color:var(--soft);display:block}.money b{font-size:18px}.money .g b{color:var(--ok)}
.tel{color:var(--blue);font-weight:600;text-decoration:none;display:inline-flex;align-items:center;gap:5px}.tel svg{width:15px;height:15px}
.mut{color:var(--soft);font-size:13px;border:1px dashed #c5d1de;border-radius:14px;padding:12px;text-align:center;margin-bottom:12px}
.prog{display:block;height:6px;border-radius:6px;background:var(--line);margin-top:8px;overflow:hidden}.prog i{display:block;height:100%;background:var(--ok)}
.tbl td.late{color:var(--bad);font-weight:600}
.lt{color:var(--bad);font-size:12px;font-weight:600}
`;
let S = { lang: 'ar', screen: 'form' };
try { const l = localStorage.getItem('mo-lang'); if (l === 'ar' || l === 'en') S.lang = l; } catch (e) {}
const $ = (id) => document.getElementById(id);
const L = () => T[S.lang];
const nm = (r) => (ar() ? r[1] : r[2]);
const planW = (p) => ({ 1: L().p1, 2: L().p2, 3: L().p3 })[p];
const chip = (r) => { const s = stOf(r); return `<span class="chip ${s}">${s === 'late' ? L().lateD(r[9]) : L()[s]}</span>`; };

function hdr(who, tabs, on) {
  const t = L();
  return `<header class="hd"><div class="in"><div class="r"><span class="lg"><img src="${LOGO}" alt=""></span><span class="nm"><b>${t.app}</b><small>${who}</small></span>
   <button class="hchip" data-lang>${t.lang}</button><button class="hchip">${t.out}</button></div>
   ${tabs.length > 1 ? `<nav class="tabs">${tabs.map(([l, i], k) => `<button class="${k === on ? 'on' : ''}">${ic(i)}${l}</button>`).join('')}</nav>` : ''}</div></header>`;
}
const fld = (lab, val, req = true, extra = '') => `<label>${lab}${req ? ' <span class="req">*</span>' : ` <span class="op">(${L().opt})</span>`}</label><input value="${val}" ${extra} readonly>`;

function formScreen() {
  const t = L(), sup = [[t.newInst, 'plus'], [t.mineTab, 'list']];
  const sched = PLAN[2].map((a, i) => `<div class="ins ${i ? '' : 'now'}"><span class="n">${i + 1}</span><span class="x"><b>${i ? `${t.dueOn} ${d8('11/01/2027')}` : t.nowLbl}</b><span>${i ? t.laterLbl : t.atInstall.split('·')[0]}</span></span><span class="a">${iqd(a)}</span></div>`).join('');
  return `${hdr(t.sup, sup, 0)}<main>
   <div class="card"><div class="sh"><span class="ti c1">${ic('user')}</span><b>1. ${t.s1}</b></div>
    <div class="swr"><span class="x"><b>${t.encT}</b><span>${t.encS}</span></span><span class="tg" role="switch" aria-checked="true"></span></div>
    ${fld(t.team, ar() ? 'فريق 01' : 'Team 01')}${fld(t.tech, ar() ? 'حيدر سلمان' : 'Haider Salman')}
    ${fld(t.cname, nm(ROWS[0]))}
    <label>${t.phone} <span class="req">*</span></label><input value="07704128831" dir="ltr" inputmode="numeric" readonly><p class="hint">${t.phoneH}</p>
    ${fld(t.acc, '', false, 'inputmode="numeric"')}${fld(t.area, ar() ? 'حي التحرير' : 'Hay Al-Tahrir')}
   </div>
   <div class="card"><div class="sh"><span class="ti c2">${ic('meter')}</span><b>2. ${t.s2}</b></div>
    <label>${t.mtype} <span class="req">*</span></label><div class="opts"><label style="border-color:var(--navy);background:var(--navy50);font-weight:600">${t.single}</label><label>${t.three}</label><label>${t.ct}</label></div>
    ${fld(t.newSerial, '14566876232', true, 'dir="ltr"')}
   </div>
   <div class="card" style="border-color:var(--gold)"><div class="sh"><span class="ti c6">${ic('cash')}</span><b>3. ${t.s3}</b><span class="cnt">${t.enc}</span></div>
    <label>${t.plan} <span class="req">*</span></label>
    <div class="opts">${[1, 2, 3].map((p) => `<label ${p === 2 ? 'style="border-color:var(--navy);background:var(--navy50);font-weight:600;box-shadow:inset 0 0 0 1px var(--navy)"' : ''}>${planW(p)}<small>${p === 1 ? iqd(462500) : `${iqd(PLAN[p][0])} ${t.each}`}</small></label>`).join('')}</div>
    <span class="lab" style="margin-top:14px">${t.sched}</span>${sched}
    <div class="ck"><i>✓</i><span>${t.got}: ${iqd(231250)}</span></div>
    ${fld(t.rcpt, '', false, 'inputmode="numeric"')}
   </div>
   <div class="mut">${ic('pin')} ${ic('cam')} ${t.more}</div>
  </main>
  <div class="sendbar"><div class="in"><span class="pr"><b class="ok">${t.ready}</b><span class="bar"><i style="width:100%"></i></span></span><button class="primary gold">${ic('send')}${t.submit}</button></div></div>`;
}

function sentScreen() {
  const t = L(), sup = [[t.newInst, 'plus'], [t.mineTab, 'list']];
  const encCard = (r) => `<button class="rc pending" style="--x:1"><span class="t"><b>${r[0]}</b><span class="chip enc">${t.enc}</span></span><span class="s">${r[4]}</span>
    <span class="m2">${nm(r)} · ${d8(r[3])}</span><span class="m2">${t.paidW} ${iqd(paidOf(r))} · ${t.leftW} ${iqd(leftOf(r))}</span><span class="prog"><i style="width:${Math.round(paidOf(r) / (paidOf(r) + leftOf(r)) * 100)}%"></i></span></button>`;
  const plain = (no, sn, st, when) => `<button class="rc ${st}"><span class="t"><b>${no}</b><span class="chip ${st}">${t[st]}</span></span><span class="s">${sn}</span><span class="m2">${ar() ? 'فريق 01' : 'Team 01'} · ${d8(when)}</span></button>`;
  return `${hdr(t.sup, sup, 1)}<main><div class="msg ok">${ic('check')}<span>${t.sentMsg}: ${iqd(231250)}</span></div>
   <div class="sum"><div class="p"><b>3</b><span>${t.pending}</span></div><div class="a"><b>41</b><span>${t.approved}</span></div><div class="r"><b>1</b><span>${t.returned}</span></div></div>
   ${encCard(ROWS[0])}${plain('INS-0230', '14566876229', 'pending', '11/12/2026 10:12')}${plain('INS-0226', '14566876201', 'approved', '10/12/2026 13:40')}${encCard(ROWS[6])}${plain('INS-0221', '14566876190', 'approved', '10/12/2026 09:05')}
  </main>`;
}

function panel(r) {
  const t = L(), n = r[6], plan = PLAN[n];
  const dueOf = (i) => { const [d, m, y] = r[10].split('/').map(Number); const dt = new Date(y, m - 1 + i, d); return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`; };
  const rows = plan.map((a, i) => { const done = i < r[7], late = !done && i === r[7] && r[9];
    return `<div class="ins ${done ? 'done' : late ? 'late' : ''}"><span class="n">${done ? '✓' : i + 1}</span><span class="x"><b>${t.instN(i + 1, n)}</b><span>${done ? (i === 0 ? t.atInstall : `${t.paidOn} ${d8(dueOf(i))} · ${ar() ? 'سارة' : 'Sara'}`) : `${t.dueOn} ${d8(dueOf(i))}`}${late ? ` · <b class="lt" style="display:inline">${t.lateD(r[9])}</b>` : ''}</span></span><span class="a">${iqd(a)}</span></div>`; }).join('');
  const next = plan[r[7]];
  return `<div class="dh"><div class="t"><b>${nm(r)}</b>${chip(r)}</div><div class="mm">${r[0]} · ${t.teamW} ${r[5]} · ${t.instDate} ${d8(r[10])}</div></div>
   <div class="db"><div class="kv"><div><span>${t.cols[2]}</span><b><a class="tel">${ic('phone')}<bdi dir="ltr">${r[3]}</bdi></a></b></div><div><span>${t.cols[3]}</span><b dir="ltr" style="display:block;text-align:start">${r[4]}</b></div>
    <div><span>${t.paidW}</span><b>${iqd(paidOf(r))}</b></div><div><span>${t.leftW}</span><b>${iqd(leftOf(r))}</b></div></div>
    <span class="lab">${t.inst} · ${planW(n)}</span>${rows}
    <span class="lab">${t.hist}</span><p class="hint" style="margin:0">${t.histL[0]}</p></div>
   ${next ? `<div class="df"><button class="primary">${ic('cash')}${t.record(iqd(next))}</button><button class="ghost">${ic('cam')}${t.photos}</button></div>` : ''}`;
}

function payScreen(withModal) {
  const t = L(), sel = ROWS[1];
  const cnt = { all: ROWS.length, owe: ROWS.filter((r) => leftOf(r) > 0).length, late: ROWS.filter((r) => stOf(r) === 'late').length, paid: ROWS.filter((r) => stOf(r) === 'paid').length };
  const kp = [['all', t.all, 'list', 'c1'], ['owe', t.owe, 'clock', 'c2'], ['late', t.late, 'alert', 'cr'], ['paid', t.paid, 'check', 'c5']];
  const got = ROWS.reduce((a, r) => a + paidOf(r), 0), left = ROWS.reduce((a, r) => a + leftOf(r), 0);
  const table = `<div class="scroll"><table class="tbl"><thead><tr>${t.cols.filter((c, i) => i !== 5).map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${ROWS.map((r) => `<tr class="click ${r === sel ? 'sel' : ''}"><td><b>${r[0]}</b></td><td>${nm(r)}</td><td><bdi dir="ltr">${r[3]}</bdi></td><td>${r[4]}</td><td>${planW(r[6])}</td><td>${leftOf(r) ? fmt(leftOf(r)) : '—'}</td><td class="${r[9] ? 'late' : ''}">${r[8] ? d8(r[8]) : '—'}</td><td>${chip(r)}</td></tr>`).join('')}</tbody></table></div>`;
  const modal = withModal ? `<div class="modal"><div class="box pad"><h3>${t.recT}</h3><p class="hint" style="margin:0 0 6px">${t.recS}</p>
    <label>${t.amount}</label><input value="154,000 ${ar() ? 'د.ع' : 'IQD'}" dir="ltr" readonly style="background:#f4f6fa;font-weight:600"><p class="hint">${t.fixed}</p>
    <div class="row"><div><label>${t.date} <span class="req">*</span></label><input value="11/12/2026" dir="ltr" readonly></div><div>${fld(t.rcpt, '4471', false, 'dir="ltr"')}</div></div>
    ${fld(t.note, '', false)}
    <div class="msg ok" style="margin:14px 0 12px">${ic('check')}<span>${t.after}</span></div>
    <div style="display:flex;gap:8px"><button class="primary okb" style="flex:1">${ic('check')}${t.save}</button><button class="ghost">${t.cancel}</button></div></div></div>` : '';
  return `${hdr(t.officer, [], 0)}<main class="wide"><div class="rev"><div>
   <div class="kp">${kp.map(([s, l, i, c]) => `<button class="${s === 'all' ? 'on' : ''}"><span class="ti ${c}" ${c === 'cr' ? 'style="background:var(--badbg);color:var(--bad)"' : ''}>${ic(i)}</span><span><b>${cnt[s]}</b><span>${l}</span></span></button>`).join('')}</div>
   <div class="money"><div class="g"><span>${t.received}</span><b>${iqd(got)}</b></div><div><span>${t.remain}</span><b>${iqd(left)}</b></div></div>
   <div class="tools"><input type="search" placeholder="${t.search}" readonly><select><option>${t.allTeams}</option></select><select><option>${t.allPlans}</option></select><button class="ghost">${ic('dl')}${t.export}</button></div>
   <p class="hint" style="margin:0 0 8px">${ROWS.length} ${t.of} ${ROWS.length}</p>${table}
  </div><aside class="rp">${panel(sel)}</aside></div></main>${modal}`;
}

function mobScreen() {
  const t = L(), late = ROWS.filter((r) => stOf(r) === 'late'), rest = ROWS.filter((r) => stOf(r) === 'owe');
  const kp = [['all', t.all, 'list', 'c1', ROWS.length], ['owe', t.owe, 'clock', 'c2', late.length + rest.length], ['late', t.late, 'alert', 'cr', late.length], ['paid', t.paid, 'check', 'c5', ROWS.length - late.length - rest.length]];
  const card = (r) => `<button class="rc ${stOf(r) === 'late' ? 'returned' : 'pending'}"><span class="t"><b>${nm(r)}</b>${chip(r)}</span>
   <span class="m2">${r[0]} · ${t.cols[3]} <bdi dir="ltr">${r[4]}</bdi></span><span class="m2"><a class="tel">${ic('phone')}<bdi dir="ltr">${r[3]}</bdi></a></span>
   <span class="m2">${t.nextW}: ${iqd(PLAN[r[6]][r[7]])} · ${d8(r[8])} · ${t.leftW} ${iqd(leftOf(r))}</span></button>`;
  return `${hdr(t.officer, [], 0)}<main><div class="rev"><div>
   <div class="kp">${kp.map(([s, l, i, c, n]) => `<button class="${s === 'late' ? 'on' : ''}"><span class="ti ${c}" ${c === 'cr' ? 'style="background:var(--badbg);color:var(--bad)"' : ''}>${ic(i)}</span><span><b>${n}</b><span>${l}</span></span></button>`).join('')}</div>
   <div class="tools"><input type="search" placeholder="${t.search}" readonly></div>${late.map(card).join('')}</div></div></main>`;
}

const PHONE = { form: 1, sent: 1, mob: 1 };
function mount(host, html, cls) {
  const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${APPCSS}${EXTRA}</style><div class="wrap ${cls}" dir="${ar() ? 'rtl' : 'ltr'}" lang="${S.lang}">${html}</div>`;
}
const APPCSS = $('appcss').textContent.replace(/@font-face\{[^}]*\}/, '').replace(':root{', ':host{').replace(/body\{[^}]*\}/, '');
let fit = null;
function render() {
  const t = L();
  document.documentElement.lang = S.lang; $('page').dir = ar() ? 'rtl' : 'ltr';
  for (const k of ['brand', 'title', 'lead', 'flowT', 'mineT', 'dataT', 'scopeT']) $('t-' + k).textContent = t[k];
  $('flow').innerHTML = t.flow.map((x) => `<li>${x}</li>`).join(''); $('mine').innerHTML = t.mine.map((x) => `<li>${x}</li>`).join('');
  $('data').innerHTML = t.data.map((x) => `<li>${x}</li>`).join(''); $('scope').innerHTML = t.scope.map((x) => `<li>${x}</li>`).join('');
  $('t-ask').innerHTML = t.ask;
  $('l-ar').setAttribute('aria-pressed', ar()); $('l-en').setAttribute('aria-pressed', !ar());
  $('screens').innerHTML = Object.entries(t.sc).map(([k, l]) => `<button data-screen="${k}" aria-pressed="${S.screen === k}">${l}</button>`).join('');
  const sd = t.side[S.screen], ph = PHONE[S.screen];
  const st = $('stage'); st.className = 'stage' + (ph ? ' ph' : '');
  st.innerHTML = `${ph ? '<div class="phone"><div id="host"></div></div>' : '<div class="lap"><div class="bar"><i></i><i></i><i></i></div><div class="box" id="box"><div class="lapin"><div id="host"></div></div></div></div>'}
   <div class="note"><h2>${sd[0]}</h2><ul>${sd.slice(1).map((x) => `<li>${x}</li>`).join('')}</ul><p class="small">${t.sample}</p></div>`;
  const html = S.screen === 'form' ? formScreen() : S.screen === 'sent' ? sentScreen() : S.screen === 'pay' ? payScreen(false) : S.screen === 'rec' ? payScreen(true) : mobScreen();
  mount($('host'), html, ph ? 'P' : 'L');
  if (fit) fit.disconnect();
  if (!ph) { const box = $('box'), inner = box.firstElementChild;
    fit = new ResizeObserver(() => { const k = Math.min(1, box.clientWidth / 1280); inner.style.transform = `scale(${k})`; box.style.height = `${720 * k}px`; }); fit.observe(box); }
}
function setLang(l) { S.lang = l; try { localStorage.setItem('mo-lang', l); } catch (e) {} render(); }
document.addEventListener('click', (e) => {
  const b = e.composedPath().find((x) => x.tagName === 'BUTTON'); if (!b) return;
  if (b.id === 'l-ar') return setLang('ar'); if (b.id === 'l-en') return setLang('en');
  if (b.hasAttribute('data-lang')) return setLang(ar() ? 'en' : 'ar');
  if (b.dataset.screen) { S.screen = b.dataset.screen; render(); }
});
render();
