Object.assign(IC,{
  wifi:'<path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1"/>',
  wifioff:'<path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0"/><path d="M3 3l18 18"/>',
  box:'<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>', check:'<path d="M5 12l5 5 9-10"/>', alert:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', save:'<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>', meter:'<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8 8h8M8 12h5"/>',
  play:'<path d="M8 5l11 7-11 7z"/>', stop:'<rect x="6" y="6" width="12" height="12" rx="2"/>', sync:'<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>', back:'<path d="M15 5l-7 7 7 7"/>'
});
const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
const T = {
 ar: {
  eyebrow:'المرحلة 16 · تصميم للموافقة', title:'العمل بدون إنترنت',
  lead:'المشرف يكمل عمله في مكان بلا تغطية: يبدأ العمل ويوقفه، ويركّب ويرسل العدادات. كل شيء يُحفظ في الهاتف بصوره، ويُرسل وحده عند عودة الإنترنت، بالترتيب، ولا يُرسل شيء مرتين.',
  screen:'الشاشة:', sample:'رسم تجريبي', samplenote:'أسماء وأرقام وهمية. اختر الشاشة من الأعلى.',
  sc:{today:'بدون إنترنت', form:'الاستمارة', out:'صندوق الإرسال', send:'عاد الإنترنت', bad:'سجل يحتاج تصحيح', start:'بدء العمل بلا إنترنت'},
  app:'نظام العدادات الذكية', lang:'English', me:'م',
  off:'<b>بدون إنترنت.</b> يمكنك متابعة العمل؛ كل شيء يُحفظ في الهاتف ويُرسل وحده.', on:'عاد الإنترنت · جارٍ إرسال 3 من الهاتف…', onDone:'أُرسل كل شيء ✓',
  obT:'3 بانتظار الإرسال', obS:'تُرسل وحدها عند عودة الإنترنت', taskT:'T-0007 · حي التحرير', taskS:'تعمل منذ 08:12 · فريق 01',
  run:'تعمل الآن (محفوظ في الهاتف)', runS:'بدأ 09:41 حسب ساعة الهاتف · يُرسل عند عودة الإنترنت',
  formT:'تركيب عداد جديد', formS:'T-0007 · حي التحرير', near:'المشتركون القريبون (محفوظون في الهاتف لهذه المهمة)',
  nearL:[['زينب عباس جاسم','330288358204','12 م'],['مصطفى حميد ناصر','330288355200','27 م'],['علي جبار محمد','330288349089','46 م']],
  saveBtn:'حفظ في الهاتف', saveNote:'لا يوجد إنترنت: يُحفظ مع صوره الست، ويُرسل وحده. فحص الرقم المكرر يتم عند الوصول.',
  outT:'صندوق الإرسال', outS:'ما ينتظر الإرسال من هذا الهاتف',
  rows:[['play','بدء العمل · T-0007','09:41','wait'],['meter','زينب عباس جاسم · 14566876232','6 صور · 2.1 م.ب','wait'],['meter','مصطفى حميد ناصر · 14566876118','6 صور · 2.0 م.ب','wait']],
  st:{wait:'ينتظر',send:'جارٍ الإرسال',ok:'أُرسل',bad:'يحتاج تصحيح'},
  sendRows:[['play','بدء العمل · T-0007','09:41','ok'],['meter','زينب عباس جاسم · INS-0212','أُرسل 10:05','ok'],['meter','مصطفى حميد ناصر · 14566876118','الصورة 4 من 6','send']],
  badRows:[['meter','مصطفى حميد ناصر · 14566876118','رقم العداد مسجّل لعداد آخر: INS-0209 (فريق 02). صحّح الرقم وأعد الإرسال.','bad'],['meter','زينب عباس جاسم · INS-0212','أُرسل 10:05','ok']],
  fix:'افتح وصحّح', sendNow:'أرسل الآن', retry:'المحاولة التالية بعد 30 ثانية',
  side:{
   today:['بدون إنترنت','شريط واضح يقول إن الهاتف بلا إنترنت وإن العمل مستمر.','قائمة المهام تعمل من النسخة المحفوظة (موجودة منذ المرحلة 11).','مربع «بانتظار الإرسال» يعدّ ما في الهاتف، ويفتح صندوق الإرسال.'],
   form:['الاستمارة بلا إنترنت','نفس الاستمارة؛ زر «إرسال» يصبح «حفظ في الهاتف».','المشتركون القريبون ومحولات المهمة تُحفظ في الهاتف عند فتح المهمة بالإنترنت، فالقائمة تعمل بلا إنترنت.','الصور الست تُحفظ في الهاتف مع السجل.','فحص الرقم المكرر يحتاج الإنترنت: يتم عند الوصول (قاعدة البيانات تمنعه دائماً).'],
   out:['صندوق الإرسال','كل ما في الهاتف: بدء/إيقاف العمل والعدادات، بالترتيب.','يُرسل وحده: عند عودة الإنترنت، عند فتح التطبيق، وكل 30 ثانية ما دام شيء ينتظر. على أندرويد يُرسل حتى والتطبيق مغلق.','زر «أرسل الآن» لمن لا يريد الانتظار.'],
   send:['عاد الإنترنت','يُرسل بالترتيب: بدء العمل أولاً، ثم العدادات، ثم الإيقاف.','لكل سجل رقم من الهاتف؛ إن انقطع الإرسال في المنتصف يُعاد بلا تكرار (الصور تُستبدل، السجل يُتجاهل إن وصل).','ما أُرسل يحصل على رقم INS ويظهر في قائمة المهمة ولدى عُمر.'],
   bad:['سجل يحتاج تصحيح','إن رفضته قاعدة البيانات (رقم مكرر، المهمة أُلغيت…) يبقى في الهاتف بالسبب، ولا يضيع شيء.','«افتح وصحّح» يفتح الاستمارة بنفس البيانات والصور، ثم يُرسل من جديد.','الباقي يستمر في الإرسال؛ سجل واحد لا يوقف البقية.'],
   start:['بدء وإيقاف العمل بلا إنترنت','يبدأ العمل ويُوقف بلا إنترنت، بساعة الهاتف وموقعه.','عند الوصول تأخذ قاعدة البيانات وقت الهاتف إن وصل متأخراً (ليس في المستقبل ولا أقدم من 3 أيام)، وتعلّم الجلسة «أُرسلت متأخرة».','نفس قواعد المرحلة 13: مهمته، لليوم، جلسة واحدة مفتوحة.']
  },
  flowT:'كيف يعمل', flow:['المشرف يفتح مهمته بالإنترنت: تُحفظ في الهاتف المهمة ومحولاتها والمشتركون القريبون منها.','في مكان بلا تغطية: يبدأ العمل، يركّب، يلتقط الصور، ويضغط «حفظ في الهاتف».','يظهر العدد في «بانتظار الإرسال».','عند عودة الإنترنت يُرسل كل شيء وحده بالترتيب، ويحصل كل عداد على رقم INS.','ما رُفض يبقى في الهاتف بسببه حتى يصحّحه المشرف.'],
  dataT:'البيانات', data:['في الهاتف: صندوق إرسال (IndexedDB) فيه كل عملية بصورها، ويطلب من المتصفح عدم حذف المساحة.','لا تكرار أبداً: كل عملية لها رقم من الهاتف، وقاعدة البيانات تتجاهل ما وصل من قبل (موجود منذ المرحلتين 13 و14).','قاعدة البيانات (إضافة فقط): وقت الالتقاط من الهاتف على كل عداد، وقبول وقت الهاتف لبدء/إيقاف عمل وصل متأخراً مع علامة، ودالة قراءة لمشتركي منطقة المهمة (بلا هواتف).','الوقت المعتمد للإرسال يبقى وقت الخادم؛ وقت الهاتف يُحفظ بجانبه ويُرى في المراجعة.'],
  scopeT:'ما ليس الآن', scope:['الخريطة بلا إنترنت (صور الخريطة التي فُتحت من قبل تبقى في الهاتف منذ المرحلة 8).','تصحيح العداد الذي أرجعه المكتب: المرحلة 20.','الاستمارة المصغرة تبقى كما هي (تحتاج الإنترنت).'],
  ask:'<b>هل التصميم مناسب؟</b> نقطة واحدة: قبول وقت الهاتف للعمل المتأخر حتى 3 أيام، لأن ساعة الهاتف قد تكون خاطئة؛ نحفظ الوقتين ونعلّم الجلسة ليراها المخطط.'
 },
 en: {
  eyebrow:'Phase 16 · design for approval', title:'Working without internet',
  lead:'The supervisor keeps working where there is no coverage: starts and stops work, installs and sends meters. Everything is kept on the phone with its photos and sent by itself when the internet returns, in order, and nothing is ever sent twice.',
  screen:'Screen:', sample:'Sample', samplenote:'Made-up names and numbers. Pick a screen above.',
  sc:{today:'No internet', form:'The form', out:'Outbox', send:'Internet back', bad:'Record needing a fix', start:'Start work offline'},
  app:'Smart Meter Operations', lang:'عربي', me:'S',
  off:'<b>No internet.</b> Keep working; everything is kept on the phone and sent by itself.', on:'Internet back · sending 3 from the phone…', onDone:'Everything sent ✓',
  obT:'3 waiting to send', obS:'Sent by themselves when the internet returns', taskT:'T-0007 · Hay Al-Tahrir', taskS:'Working since 08:12 · Team 01',
  run:'Working now (kept on the phone)', runS:'Started 09:41 by the phone\'s clock · sent when the internet returns',
  formT:'Install a new meter', formS:'T-0007 · Hay Al-Tahrir', near:'Nearby customers (kept on the phone for this task)',
  nearL:[['Zainab Abbas Jasim','330288358204','12 m'],['Mustafa Hameed Nasser','330288355200','27 m'],['Ali Jabbar Mohammed','330288349089','46 m']],
  saveBtn:'Save on the phone', saveNote:'No internet: kept with its six photos and sent by itself. The duplicate-number check happens on arrival.',
  outT:'Outbox', outS:'What is waiting to be sent from this phone',
  rows:[['play','Start work · T-0007','09:41','wait'],['meter','Zainab Abbas Jasim · 14566876232','6 photos · 2.1 MB','wait'],['meter','Mustafa Hameed Nasser · 14566876118','6 photos · 2.0 MB','wait']],
  st:{wait:'Waiting',send:'Sending',ok:'Sent',bad:'Needs a fix'},
  sendRows:[['play','Start work · T-0007','09:41','ok'],['meter','Zainab Abbas Jasim · INS-0212','sent 10:05','ok'],['meter','Mustafa Hameed Nasser · 14566876118','photo 4 of 6','send']],
  badRows:[['meter','Mustafa Hameed Nasser · 14566876118','This meter number belongs to another meter: INS-0209 (Team 02). Fix the number and send again.','bad'],['meter','Zainab Abbas Jasim · INS-0212','sent 10:05','ok']],
  fix:'Open and fix', sendNow:'Send now', retry:'Next try in 30 seconds',
  side:{
   today:['No internet','A clear bar says the phone is offline and the work goes on.','The task list works from the saved copy (there since phase 11).','A "waiting to send" box counts what is on the phone and opens the outbox.'],
   form:['The form without internet','The same form; "Send" becomes "Save on the phone".','The nearby customers and the task\'s transformers are kept on the phone when the task is opened with internet, so the list works offline.','The six photos are kept on the phone with the record.','The duplicate-number check needs the internet: it happens on arrival (the database always blocks it).'],
   out:['The outbox','Everything on the phone: work starts and stops and the meters, in order.','Sent by itself: when the internet returns, when the app opens, and every 30 seconds while something waits. On Android it sends even with the app closed.','"Send now" for those who do not want to wait.'],
   send:['Internet back','Sent in order: the work start first, then the meters, then the stop.','Every item has an id made on the phone; if sending breaks halfway it is resent with no double (photos are replaced, the record is skipped if it arrived).','What arrives gets its INS number and shows in the task\'s list and for Omed.'],
   bad:['A record needing a fix','If the database refuses it (duplicate number, task cancelled…) it stays on the phone with the reason; nothing is lost.','"Open and fix" opens the form with the same data and photos, then it is sent again.','The rest keep sending; one record never holds up the others.'],
   start:['Start and stop work offline','Work is started and stopped without internet, with the phone\'s clock and location.','On arrival the database takes the phone\'s time when it arrives late (not in the future, not older than 3 days) and marks the session "sent late".','The same rules as phase 13: their task, for today, one open session.']
  },
  flowT:'How it works', flow:['The supervisor opens the task with internet: the task, its transformers and the customers near it are kept on the phone.','Where there is no coverage: starts work, installs, takes the photos, taps "Save on the phone".','The count shows in "waiting to send".','When the internet returns everything is sent by itself, in order, and each meter gets its INS number.','Anything refused stays on the phone with its reason until the supervisor fixes it.'],
  dataT:'Data', data:['On the phone: an outbox (IndexedDB) holding every action with its photos; the browser is asked not to clear it.','Never a double: every action has an id made on the phone, and the database skips what already arrived (there since phases 13 and 14).','Database (added only): the capture time from the phone on every meter, the phone\'s time accepted for a work start/stop that arrives late (with a mark), and a read function for the customers of the task\'s area (no phones).','The send time stays the server\'s; the phone\'s time is kept beside it and shown in review.'],
  scopeT:'Not now', scope:['The map without internet (map tiles already opened stay on the phone since phase 8).','Fixing a meter the office returned: phase 20.','The mini form stays as it is (needs internet).'],
  ask:'<b>Is the design right?</b> One point: the phone\'s time is accepted for late work up to 3 days, since a phone clock can be wrong; both times are kept and the session is marked for the planner to see.'
 }
};
let S = {lang:'ar', screen:'today'};
try { const l = localStorage.getItem('mo-lang'); if (l === 'ar' || l === 'en') S.lang = l; } catch (e) {}
const $ = (id) => document.getElementById(id);
const L = () => T[S.lang];
function head(title, sub) { const t = L(); return `<div class="ptop task"><div class="prow"><span class="tile"><img src="${LOGO}" alt=""></span><b>${t.app}</b><button class="lng" data-lang>${t.lang}</button><span class="av">${t.me}</span></div><div class="tt"><span class="bk">${svg('back')}</span><div><b>${title}</b><span>${sub}</span></div></div></div>`; }
const off = () => `<div class="offbar">${svg('wifioff')}<span>${L().off}</span></div>`;
const obox = () => { const t = L(); return `<div class="obox" data-go="out"><span class="ti">${svg('box')}<i>3</i></span><span style="flex:1"><b>${t.obT}</b><small>${t.obS}</small></span></div>`; };
const row = (r) => { const t = L(), icon = r[3] === 'ok' ? 'check' : r[3] === 'send' ? 'sync' : r[3] === 'bad' ? 'alert' : r[0];
  return `<div class="orow ${r[3] === 'bad' ? 'bad' : ''}"><span class="ti t-${r[3]}">${r[3] === 'send' ? `<svg class="spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">${IC.sync}</svg>` : svg(icon)}</span><span class="tx"><b><bdi>${r[1]}</bdi></b><small>${r[3] === 'bad' ? t.st.bad : `<bdi>${r[2]}</bdi>`}</small>${r[3] === 'send' ? '<div class="prog2"><i></i></div>' : ''}</span><span class="chip ${r[3] === 'ok' ? 'a' : r[3] === 'bad' ? 'r' : 'p'}">${t.st[r[3]]}</span>${r[3] === 'bad' ? `<span class="why">${r[2]}</span><span class="fix">${t.fix}</span>` : ''}</div>`; };
function screen() {
  const t = L();
  if (S.screen === 'today') return `${head(t.taskT, t.taskS)}<div class="pbody form">${off()}${obox()}<button class="addb" data-go="form">${svg('meter')}${S.lang === 'ar' ? 'تركيب عداد' : 'Install a meter'}</button><div class="prog"><div class="t"><span>${S.lang === 'ar' ? 'المركّب في هذه المهمة' : 'Installed in this task'}</span><b dir="ltr">12 / 40</b></div><div class="pbar2"><i style="width:30%"></i></div></div></div>`;
  if (S.screen === 'form') return `${head(t.formT, t.formS)}<div class="pbody form">${off()}<div class="fsec"><div class="sh"><span class="n">1</span><b>${S.lang === 'ar' ? 'المشترك' : 'Customer'}</b></div><div class="fld"><label>${t.near}</label><div class="near">${t.nearL.map((c, i) => `<div class="ncard ${i === 0 ? 'on' : ''}"><span class="rd"></span><span class="tx"><b>${c[0]}</b><small><bdi dir="ltr">${c[1]}</bdi></small></span><span class="ds"><bdi dir="ltr">${c[2]}</bdi></span></div>`).join('')}</div></div></div></div>
    <div class="sendbar"><div class="left"><span>${S.lang === 'ar' ? 'جاهز' : 'Ready'}</span><b class="ok">✓</b></div><button class="sbtn" data-go="out">${svg('save')}${t.saveBtn}</button><div class="note2">${t.saveNote}</div></div>`;
  if (S.screen === 'out') return `${head(t.outT, t.outS)}<div class="pbody form">${off()}${t.rows.map(row).join('')}<p class="note2">${t.retry}</p><button class="sbtn" style="margin-top:8px" data-go="send">${svg('sync')}${t.sendNow}</button></div>`;
  if (S.screen === 'send') return `${head(t.outT, t.outS)}<div class="pbody form"><div class="onbar">${svg('wifi')}<span>${t.on}</span></div>${t.sendRows.map(row).join('')}</div>`;
  if (S.screen === 'bad') return `${head(t.outT, t.outS)}<div class="pbody form"><div class="onbar">${svg('wifi')}<span>${t.onDone.replace('كل شيء','الباقي').replace('Everything','The rest')}</span></div>${t.badRows.map(row).join('')}</div>`;
  return `${head(t.taskT, t.taskS)}<div class="pbody form">${off()}<div class="runo"><div class="r1"><i></i>${t.run}</div><b dir="ltr">00:24:10</b><small>${t.runS}</small></div>${obox()}</div>`;
}
function render() {
  const t = L(), ar = S.lang === 'ar';
  document.documentElement.lang = S.lang; $('page').dir = ar ? 'rtl' : 'ltr';
  for (const id of ['eyebrow', 'title', 'lead', 'sample', 'samplenote', 'screen']) $('t-' + id).textContent = t[id];
  $('t-flow').textContent = t.flowT; $('t-data').textContent = t.dataT; $('t-scope').textContent = t.scopeT;
  $('flow').innerHTML = t.flow.map(x => `<li>${x}</li>`).join(''); $('data').innerHTML = t.data.map(x => `<li>${x}</li>`).join(''); $('scope').innerHTML = t.scope.map(x => `<li>${x}</li>`).join('');
  $('t-ask').innerHTML = t.ask;
  $('l-ar').setAttribute('aria-pressed', ar); $('l-en').setAttribute('aria-pressed', !ar);
  $('screens').innerHTML = Object.entries(t.sc).map(([k, l]) => `<button data-screen="${k}" aria-pressed="${S.screen === k}">${l}</button>`).join('');
  const sd = t.side[S.screen];
  $('frame').innerHTML = `<div class="duo"><div class="phone-row"><div class="app phone" dir="${ar ? 'rtl' : 'ltr'}" lang="${S.lang}">${screen()}</div></div><div class="snote"><h3>${sd[0]}</h3><ul>${sd.slice(1).map(x => `<li>${x}</li>`).join('')}</ul></div></div>`;
}
function setLang(l) { S.lang = l; try { localStorage.setItem('mo-lang', l); } catch (e) {} render(); }
document.addEventListener('click', (e) => {
  const b = e.target.closest('button,a,[data-go]'); if (!b) return;
  if (b.id === 'l-ar') return setLang('ar'); if (b.id === 'l-en') return setLang('en');
  if (b.hasAttribute('data-lang')) return setLang(S.lang === 'ar' ? 'en' : 'ar');
  if (b.dataset.screen) { S.screen = b.dataset.screen; return render(); }
  if (b.dataset.go) { e.preventDefault(); S.screen = b.dataset.go; render(); }
});
render();
