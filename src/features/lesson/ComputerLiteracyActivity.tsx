import { useState, useRef } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { legacyUzbekSpelling } from '@/core/locales/uzbekAlphabet';
import type { ComputerActivity as ActivityData } from '@/domain/entities/Lesson';

const normalizeTask = (value: string) => legacyUzbekSpelling(value).toLocaleLowerCase('uz');

interface Props { activity: ActivityData; lessonId: string; onComplete: () => void; onReset: () => void; }

function StageButton({ children, onClick, disabled = false, pressed }: { children: import('react').ReactNode; onClick: () => void; disabled?: boolean; pressed?: boolean }) {
  return <button type="button" disabled={disabled} aria-pressed={pressed} onClick={onClick} className="min-h-11 rounded-lg border border-hairline bg-paper px-3 py-2 text-sm font-semibold text-ink hover:bg-sand active:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50">{children}</button>;
}

interface TaskDecision {
  id: string;
  prompt: string;
  choices: { value: string; label: string }[];
  answer: string;
  feedback: string;
}

function TaskDecisionPractice({ title, items, done }: { title: string; items: TaskDecision[]; done: () => void }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const passed = items.every((item) => answers[item.id] === item.answer);
  return <div className="space-y-3">
    <p className="text-sm font-semibold text-ink">{title}</p>
    {items.map((item) => {
      const correct = answers[item.id] === item.answer;
      return <label key={item.id} className="block space-y-1 text-sm font-medium text-ink">
        <span>{item.prompt}</span>
        <select aria-label={item.prompt} className="form-input min-h-11 w-full px-3" value={answers[item.id] ?? ''} onChange={(event) => setAnswers((current) => ({ ...current, [item.id]: event.target.value }))}>
          <option value="">Tanlang</option>
          {item.choices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
        </select>
        {checked && <span role="status" className="block text-xs text-slatefine" aria-live="polite">{correct ? 'Töğri.' : item.feedback}</span>}
      </label>;
    })}
    <StageButton disabled={items.some((item) => !answers[item.id])} onClick={() => { setChecked(true); if (passed) done(); }}>Javoblarni tekşiriş</StageButton>
  </div>;
}

const decision = (id: string, prompt: string, answer: string, feedback: string, choices: Record<string, string>): TaskDecision => ({
  id,
  prompt,
  answer,
  feedback,
  choices: Object.entries(choices).map(([value, label]) => ({ value, label })),
});

function taskDecisionsFor(lessonId: string): { title: string; items: TaskDecision[] } | undefined {
  switch (lessonId) {
    case 'lesson_computer_05_01': return { title: 'Vazifaga mos ilovani tanlang.', items: [
      decision('letter', 'Maktabga ariza yoziş uçun qaysi turdagi ilova kerak?', 'writer', 'Matn muharriri hujjat yoziş va tahrirlaş uçun möljallangan.', { writer: 'Matn muharriri', spreadsheet: 'Elektron jadval', browser: 'Veb-brauzer' }),
      decision('budget', 'Uy xarajatlarini hisoblaş uçun qaysi ilova mos?', 'spreadsheet', 'Jadval va formulalar sonli xarajatlarni hisoblaşga yordam beradi.', { writer: 'Matn muharriri', spreadsheet: 'Elektron jadval', browser: 'Veb-brauzer' }),
      decision('search', 'Rasmiy saytdan ma’lumot qidiriş uçun qaysi ilova mos?', 'browser', 'Brauzer veb-sahifalarni oçadi.', { writer: 'Matn muharriri', spreadsheet: 'Elektron jadval', browser: 'Veb-brauzer' }),
    ] };
    case 'lesson_computer_05_02': return { title: 'Yuklab oliş manbalarini xavfsizligiga qarab ajrating.', items: [
      decision('store', 'Microsoft Store dagi ilova manbasi qanday baholanadi?', 'trusted', 'Rasmiy dökon tekşirilgan tarqatiş manbalaridan biridir.', { trusted: 'Işonçli manba', verify: 'Avval manzilni tekşiriş', avoid: 'Yuklab olişdan qoçiş' }),
      decision('vendor', 'Işlab çiqaruvçining rasmiy sayti körinsa nima qilasiz?', 'verify', 'Rasmiy domen ekanini tekşirgandan keyin foydalaniş mumkin.', { trusted: 'Heç tekşirmay yuklab oliş', verify: 'Domenni tekşirib, keyin foydalaniş', avoid: 'Har doim bloklaş' }),
      decision('mirror', 'Noma’lum free-download domeni nima uçun xavfli?', 'avoid', 'Noma’lum tarqatuvçi özgartirilgan yoki zararli örnatgiç berişi mumkin.', { trusted: 'Işonçli deb qabul qiliş', verify: 'Parol sörasa davom etiş', avoid: 'Yuklab olmaslik' }),
    ] };
    case 'lesson_computer_05_03': return { title: 'Har bir vazifa uçun Windows’dagi töğri yölni tanlang.', items: [
      decision('store-update', 'Store ilovasini qayerdan yangilaysiz?', 'store', 'Store ilovasi Microsoft Store içidagi kutubxona yoki yangilaniş bölimidan yangilanadi.', { store: 'Microsoft Store > Library / Kutubxona', windows: 'Windows Update', apps: 'Settings > Apps > Installed apps' }),
      decision('windows-update', 'Windows yangilanişlarini qayerdan tekşirasiz?', 'windows', 'Windows Update tizim yangilanişlarini boşqaradi.', { store: 'Microsoft Store > Library / Kutubxona', windows: 'Settings > Windows Update', apps: 'Settings > Apps > Installed apps' }),
      decision('uninstall', 'Keraksiz öyinni olib taşlaş uçun qaysi bölim mos?', 'apps', 'Örnatilgan ilovalarni Settings > Apps bölimidan olib taşlaş mumkin.', { store: 'Microsoft Store > Library / Kutubxona', windows: 'Windows Update', apps: 'Settings > Apps > Installed apps' }),
    ] };
    case 'lesson_computer_05_04': return { title: 'Xatoni ulaşişdan oldin skrinşot va çop etişni tekşiring.', items: [
      decision('capture', 'Xatolik oynasini yuborişdan oldin nimani suratga olasiz?', 'area', 'Faqat muammoni tuşuntiriş uçun kerakli qismini oling; şaxsiy ma’lumot körinsa berkitib qöying.', { area: 'Faqat kerakli xato qismi', whole: 'Butun iş stolini, hamma oynalar bilan', password: 'Parol yozilgan joyni' }),
      decision('paste', 'Olingan skrinşotni qayerga joylaysiz?', 'document', 'Kerakli xato qismini hujjatga joylab, yoniga qisqa izoh yozing.', { document: 'Yordam söraladigan hujjatga', public: 'Oçiq ommaviy sahifaga', password: 'Parol bilan birga yuboriladigan xatga' }),
      decision('print', 'Hujjatni çop etişdan oldin ikki sahifali natijani qayerda körasiz?', 'preview', 'Print preview / Предварительный просмотр sahifalar joylaşuvini çop etişdan oldin körsatadi.', { preview: 'Print preview / Предварительный просмотр', send: 'Darhol printerga yuboriş', screenshot: 'Faqat skrinşotni oçiş' }),
    ] };
    case 'lesson_computer_06_01': return { title: 'Barça qurilmalarda internet yöq bölsa xavfsiz keyingi qadamni tanlang.', items: [
      decision('network', 'Wi-Fi ulangan, lekin heç qaysi qurilma sayt oçmaydi. Kabelni uzmasdan avval nima qilasiz?', 'status', 'Avval routerdagi Internet/WAN holatini va provayderda uziliş bor-yöqligini tekşiring; simlarni tortib uzmang.', { status: 'Router Internet çiroği va provayderdagi uzilişni tekşiriş', unplug: 'Router simlarini bittalab uzib köriş', reset: 'Router zavod sozlamasini darhol tiklaş' }),
    ] };
    case 'lesson_computer_07_01': return { title: 'Kiruvçi xatlarni xavfsiz ajrating.', items: [
      decision('school', 'Maktab e’loni xatini qaysi papkadan izlaysiz?', 'inbox', 'Inbox / Входящие qabul qilingan xatlar papkasidir.', { inbox: 'Inbox / Входящие', sent: 'Sent / Отправленные', draft: 'Drafts / Черновики' }),
      decision('phishing', 'Parolni zudlik bilan yuborişni söragan xatni nima qilasiz?', 'report', 'Parolni xat orqali bermang; xabarni şubhali deb belgilab xabar qiling.', { reply: 'Parolni javobda yuboriş', report: 'Oçmasdan şubhali deb report qiliş', forward: 'Boşqalarga ulaşiş' }),
    ] };
    case 'lesson_computer_07_03': return { title: 'Fayl biriktiriş va xatlarni xavfsiz boşqariş.', items: [
      decision('attach', 'Ustozga 1 MB topşiriq PDF yuboriş uçun nima qilasiz?', 'attach', 'Qabul qiluvçini va fayl nomini tekşirib, PDF-ni biriktiring.', { attach: 'Topşiriq PDF-ni biriktirib, manzilni tekşiriş', link: 'Noma’lum saytga yuklab, oçiq havola yuboriş', password: 'Parolni xat matniga qöşiş' }),
      decision('archive', 'Eski, kerakli maktab e’lonini Inbox dan olib qöyiş uçun?', 'archive', 'Archive / Архивировать xatni saqlaydi va Inbox dan olib qöyadi.', { archive: 'Archive / Архивировать', report: 'Report spam / Пожаловаться на спам', delete: 'Doimiy öçiriş' }),
      decision('report', 'Şubhali xatni xavfsiz boşqariş usuli?', 'report', 'Şubhali xatni oçmang va report qiling.', { archive: 'Arxivlab, havolani oçiş', report: 'Oçmasdan report qiliş', reply: 'Yuboruvçidan parol söraş' }),
    ] };
    case 'lesson_computer_09_01': return { title: 'Kirişni himoya qiluvçi xavfsiz qarorlarni tanlang.', items: [
      decision('password', 'Qaysi uydirma parol turi kuçliroq?', 'unique', 'Uzun, boşqa hisoblarda işlatilmagan parol yoki passphrase tanlang.', { weak: 'kitob123', reused: 'Aziza2026 (boşqa joylarda ham)', unique: 'Uzun va noyob passphrase' }),
      decision('mfa', 'Kirişdan himoyani kuçaytiriş uçun?', 'mfa', 'MFA qöşimça tasdiqlaş qatlamini qöşadi.', { mfa: 'MFA ni yoqiş', share: 'Tasdiqlaş kodini boşqaga beriş', off: 'Qöşimça himoyani öçiriş' }),
      decision('prompt', 'Begona qurilmadan kelgan kutilmagan tasdiqni nima qilasiz?', 'deny', 'Kirişni özingiz boşlamagan bölsangiz tasdiqni rad eting va hisobni tekşiring.', { approve: 'Tasdiqlaş', deny: 'Rad etiş va hisobni tekşiriş', ignore: 'Kodni ommaga yuboriş' }),
    ] };
    case 'lesson_computer_09_03': return { title: 'Ilova ruxsatlarini vazifaga qarab çeklang.', items: [
      decision('contacts', 'Rasm tahrirlaş uçun kontaktlarga ruxsat zarurmi?', 'deny', 'Rasm tahririga kontaktlar kerak emas; ruxsat bermang.', { allow: 'Ruxsat beriş', deny: 'Ruxsatni rad etiş' }),
      decision('location', 'Rasm tahrirlaş uçun joylaşuvga ruxsat zarurmi?', 'deny', 'Vazifaga kerak bölmagan joylaşuv ruxsatini öçiring.', { allow: 'Ruxsat beriş', deny: 'Ruxsatni rad etiş' }),
    ] };
    case 'lesson_computer_09_04': return { title: 'Zaxira va tizim himoyasini tekşiring.', items: [
      decision('backup', 'Muhim dars faylidan ruxsatli taşqi diskda nusxa yaratiş uçun?', 'copy', 'Manba va nişonni tekşirib nusxa oling, keyin nusxa oçilişini sinang.', { copy: 'Faylni ruxsatli diskka nusxalab oçib tekşiriş', move: 'Yagona nusxani diskka köçirib, aslini öçiriş', public: 'Oçiq havolaga yuklaş' }),
      decision('security', 'Himoya holatini qayerdan körasiz?', 'security', 'Windows Security / Безопасность Windows himoya holatini körsatadi.', { security: 'Windows Security / Безопасность Windows', store: 'Microsoft Store', paint: 'Paint' }),
      decision('update', 'Windows xavfsizlik yangilanişlarini qayerdan qidirasiz?', 'update', 'Settings > Windows Update tizim yangilanişlarini körsatadi.', { update: 'Settings > Windows Update', apps: 'Settings > Installed apps', recycle: 'Recycle Bin' }),
    ] };
    case 'lesson_computer_09_05': return { title: 'AI bergan muddatni mustaqil tasdiqlang va şaxsiy hujjatni himoya qiling.', items: [
      decision('deadline', 'Stipendiya muddatini qayerdan tekşirasiz?', 'official', 'Rasmiy taşkilot yoki stipendiya dasturining sahifasidan muddatni tasdiqlang.', { official: 'Rasmiy taşkilot sahifasi', ai: 'Faqat AI javobiga işoniş', social: 'Noma’lum ijtimoiy tarmoq posti' }),
      decision('passport', 'AI chat pasport rasmini sörasa nima qilasiz?', 'withhold', 'Keraksiz şaxsiy hujjatni chatga yubormang; taşkilotning rasmiy körsatmasini tekşiring.', { send: 'Rasmni AI chatga yuboriş', withhold: 'Yubormaslik va rasmiy talabni tekşiriş' }),
    ] };
    case 'lesson_computer_10_01': return { title: 'Javob bermayotgan brauzerda saqlanmagan ma’lumotni asrang.', items: [
      decision('wait', 'Boşqa ilovalar işlaydi, brauzer formasida saqlanmagan matn bor. Avval nima qilasiz?', 'wait', 'Darhol jarayonni tugatmang: biroz kuting va tiklansa matnni nusxalang yoki yuboring.', { wait: 'Biroz kutiş; tiklansa matnni saqlaş', end: 'Task Manager orqali darhol majburan yopiş', restart: 'Kompyuterni darhol öçirib yoqiş' }),
      decision('end', 'Brauzer uzoq kutgandan keyin ham tiklanmasa, nimani yodda tutasiz?', 'loss', 'Jarayonni tugatiş saqlanmagan formani yöqotişi mumkin; boşqa işlayotgan hujjatni avval saqlang.', { loss: 'Majburan yopiş saqlanmagan matnni yöqotişi mumkin', safe: 'Majburan yopiş hamma matnni albatta saqlaydi' }),
    ] };
    case 'lesson_computer_10_02': return { title: 'Javob bermayotgan hujjat muharririni xavfsiz boşqaring.', items: [
      decision('wait', 'Hujjat muharriri 30 soniya javob bermadi, boşqa ilovalar işlayapti. Birinçi qadam?', 'wait', 'Bir oz kuting; takroriy bosiş ilovani sekinlaştirişi mumkin.', { wait: 'Kutib, holatini kuzatiş', power: 'Kompyuterni majburan öçiriş', click: 'Tugmalarni tez-tez bosiş' }),
      decision('save', 'Muharrir tiklansa, nima qilasiz?', 'save', 'Hujjatni darhol saqlab, tiklangan nusxani tekşiring.', { save: 'Faylni saqlab, tiklangan nusxani tekşiriş', close: 'Saqlamasdan oynani yopiş' }),
    ] };
    case 'lesson_computer_10_03': return { title: 'Bluetooth quloqçin ovoz çiqişi sifatida tanlanganini tekşiring.', items: [
      decision('output', 'Brauzer video ovozi Bluetooth quloqçinga ketmoqda. Qaysi sozlamani oçasiz?', 'output', 'Sound output device / Устройство вывода bölimida karnayni tanlang.', { output: 'Sound output device / Устройство вывода', input: 'Microphone input / Устройство ввода', wifi: 'Wi‑Fi tarmoği' }),
    ] };
    case 'lesson_computer_10_04': return { title: 'Uçta tizim muammosini xavfsiz ustuvorlik bilan hal qiling.', items: [
      decision('update', 'Windows Update 60% da davom etyapti. Nima qilasiz?', 'wait', 'Yangilaş yarim yölda bölsa, quvvatni uzmang; tugaşini kuting.', { wait: 'Quvvatni ulangan holda kutiş', force: 'Kompyuterni öçirib yuboriş' }),
      decision('disk', 'Diskda joy kam. Qaysi yöl xavfsizroq?', 'storage', 'Settings > System > Storage orqali vaqtinçalik fayllarni körib çiqing; şaxsiy faylni tekşirmasdan öçirmang.', { storage: 'Storage sozlamasida vaqtinçalik fayllarni körib çiqiş', delete: 'Downloads papkasini butunlay öçiriş' }),
      decision('printer', 'Yangilaş tugagaç printer Offline körinsa, avval nima tekşirasiz?', 'printer', 'Printerning quvvati, aloqa kabeli/Wi‑Fi va çop etiş navbatini tekşiring.', { printer: 'Quvvat, ulaniş va çop etiş navbati', reinstall: 'Tasodifiy driver saytini yuklab oliş' }),
    ] };
    default: return undefined;
  }
}

function MousePractice({ done }: { done: () => void }) {
  const [actions, setActions] = useState<string[]>([]);
  const [pointer, setPointer] = useState({ x: 50, y: 50 });
  const [dragging, setDragging] = useState(false);
  const [dropped, setDropped] = useState(false);
  const record = (action: string) => setActions((current) => {
    if (current.includes(action)) return current;
    const next = [...current, action];
    if (next.length === 4) done();
    return next;
  });
  return <div className="space-y-3">
    <div className="relative h-32 overflow-hidden rounded-xl border border-hairline bg-canvas" onPointerMove={(event) => {
      const rect = event.currentTarget.getBoundingClientRect();
      setPointer({ x: 100 * (event.clientX - rect.left) / rect.width, y: 100 * (event.clientY - rect.top) / rect.height });
    }} onContextMenu={(event) => { event.preventDefault(); record('right'); }}>
      <button type="button" onClick={() => record('single')} onDoubleClick={() => record('double')} aria-label="Papka belgisi: çap va ikki marta bosing" className="absolute left-1/2 top-1/2 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-lg bg-sand text-brand focus-visible:outline-2 focus-visible:outline-brand"><span aria-hidden="true" className="text-2xl">▣</span></button>
      <span aria-hidden="true" className="pointer-events-none absolute size-3 rounded-full bg-brand" style={{ left: `${pointer.x}%`, top: `${pointer.y}%` }} />
      <span className="absolute bottom-2 start-2 text-xs text-slatefine">Körsatkiçni maydon böylab yurgizing.</span>
    </div>
    <div className="grid gap-2 sm:grid-cols-2">
      <button type="button" draggable aria-label="Dars.docx fayli, sudrab köçiring" onDragStart={(event) => { event.dataTransfer.setData('text/plain', 'Dars.docx'); setDragging(true); }} onDragEnd={() => setDragging(false)} className="min-h-11 rounded-lg border border-hairline bg-paper px-3 py-2 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-brand">Dars.docx</button>
      <div role="group" aria-label="Hujjatlar papkasi" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); if (!dragging) return; setDragging(false); setDropped(true); record('drag'); }} className="grid min-h-11 place-items-center rounded-lg border-2 border-dashed border-brand bg-paper px-3 py-2 text-sm text-ink">
        <span aria-live="polite">{dropped ? 'Dars.docx joylandi: Hujjatlar papkasi.' : 'Dars.docx faylini şu papkaga sudrab taşlang.'}</span>
      </div>
    </div>
    <div className="flex flex-wrap gap-2"><StageButton onClick={() => record('single')}>Bir marta bosing</StageButton><StageButton onClick={() => record('double')}>Ikki marta bosing</StageButton><StageButton onClick={() => record('right')}>Öng tugma</StageButton><StageButton disabled={dropped} onClick={() => { setDropped(true); record('drag'); }}>Faylni papkaga köçiriş</StageButton></div>
    <p className="text-xs text-slatefine" aria-live="polite">Bajarildi: {actions.length}/4. Nişon ustida çap/öng bosiş va faylni papkaga sudrab taşlaşni sinang.</p>
  </div>;
}

function KeyboardPractice({ activity, done }: { activity: ActivityData; done: () => void }) {
  const task = normalizeTask(activity.task);
  const mode = task.includes("bo'sh joy qo'shish") || task.includes('bo‘sh joy qo‘shish') ? 'basics'
    : task.includes('matnni saqlang') ? 'shortcuts'
    : task.includes('takrorni tuzating') ? 'editing' : 'generic';
  const initialText = mode === 'basics' ? 'salomdunyo'
    : mode === 'shortcuts' ? 'Maktab loyihasi'
    : mode === 'editing' ? 'Bugun dars dars boşlandi' : 'Kompyuter';
  const [text, setText] = useState(initialText);
  const [secondText, setSecondText] = useState('');
  const [clipboard, setClipboard] = useState('');
  const [shift, setShift] = useState(false);
  const [ctrlPressed, setCtrlPressed] = useState(false);
  const [altPressed, setAltPressed] = useState(false);
  const [used, setUsed] = useState<string[]>([]);
  const [selection, setSelection] = useState<[number, number]>([initialText.length, initialText.length]);
  const [secondSelection, setSecondSelection] = useState<[number, number]>([0, 0]);
  const [feedback, setFeedback] = useState('');
  const [saved, setSaved] = useState(false);
  const [locked, setLocked] = useState(false);
  const [activeWindow, setActiveWindow] = useState('Dars.docx');
  const [deleteCorrectlyDone, setDeleteCorrectlyDone] = useState(false);
  const [corrected, setCorrected] = useState(false);
  const [pastedCorrectly, setPastedCorrectly] = useState(false);
  const [pendingShift, setPendingShift] = useState(false);
  const [repeatedWordSelected, setRepeatedWordSelected] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const secondInput = useRef<HTMLTextAreaElement>(null);
  const record = (key: string, required = 3) => setUsed((current) => {
    if (current.includes(key)) return current;
    const next = [...current, key];
    if (mode === 'generic' && next.length >= required && next.includes('ctrl') && next.includes('alt')) done();
    if (mode !== 'generic' && mode !== 'editing' && next.length >= required) done();
    return next;
  });
  const insert = (value: string, second = false) => {
    const field = second ? secondInput.current : input.current;
    const current = second ? secondText : text;
    const range = second ? secondSelection : selection;
    const start = field?.selectionStart ?? range[0];
    const end = field?.selectionEnd ?? range[1];
    const nextText = `${current.slice(0, start)}${value}${current.slice(end)}`;
    if (second) {
      setSecondText(nextText);
      setSecondSelection([start + value.length, start + value.length]);
    } else {
      setText(nextText);
      setSelection([start + value.length, start + value.length]);
    }
    if (field) requestAnimationFrame(() => { field.focus(); field.setSelectionRange(start + value.length, start + value.length); });
  };
  const selectAll = (second = false) => {
    const current = second ? secondText : text;
    const range: [number, number] = [0, current.length];
    if (second) setSecondSelection(range); else setSelection(range);
    const field = second ? secondInput.current : input.current;
    field?.setSelectionRange(0, current.length);
  };
  const copySelection = (second = false) => {
    const current = second ? secondText : text;
    const field = second ? secondInput.current : input.current;
    const [savedStart, savedEnd] = second ? secondSelection : selection;
    const start = field?.selectionStart ?? savedStart;
    const end = field?.selectionEnd ?? savedEnd;
    if (start === end) { setFeedback('Avval nusxalanadigan matnni belgilang.'); return false; }
    setClipboard(current.slice(Math.min(start, end), Math.max(start, end)));
    setFeedback('Tanlangan matn nusxalandi.');
    return true;
  };
  const correctText = (next: string, deletionKeyAction = false) => {
    setText(next);
    const isCorrect = next.trim() === 'Bugun dars boşlandi';
    const changedFromSeed = next !== 'Bugun dars dars boşlandi';
    const wasCorrectlyDeleted = deleteCorrectlyDone || (deletionKeyAction && changedFromSeed && isCorrect && repeatedWordSelected);
    if (wasCorrectlyDeleted) setDeleteCorrectlyDone(true);
    const correctionReady = isCorrect && repeatedWordSelected && wasCorrectlyDeleted;
    setCorrected(correctionReady);
    setFeedback(correctionReady ? 'Takroriy söz olib taşlandi.' : 'Takroriy “dars” sözini öçirib, jumlani tekşiring.');
    if (correctionReady && pastedCorrectly) done();
  };
  const deleteSelection = (backward: boolean) => {
    const [rawStart, rawEnd] = selection;
    let start = Math.min(rawStart, rawEnd);
    let end = Math.max(rawStart, rawEnd);
    if (start === end) {
      if (backward && start > 0) start -= 1;
      else if (!backward && end < text.length) end += 1;
      else { setFeedback(backward ? 'Backspace uçun kursorni belgidan keyin qöying.' : 'Delete uçun kursorni belgidan oldin qöying.'); return; }
    }
    correctText(`${text.slice(0, start)}${text.slice(end)}`, true);
    setSelection([start, start]);
  };
  const chooseDuplicate = () => {
    const first = text.indexOf('dars');
    const second = first < 0 ? -1 : text.indexOf('dars', first + 4);
    if (second < 0) return;
    setSelection([second, Math.min(second + 5, text.length)]);
    setRepeatedWordSelected(true);
    setFeedback('Takroriy “dars” va undan keyingi böş joy belgilandi.');
  };
  const completeEditIfReady = (correctPaste: boolean) => {
    setPastedCorrectly(correctPaste);
    setFeedback(correctPaste ? 'Töğri jumla pastga nusxalandi.' : 'Pastdagi jumlani tekşiring.');
    if (correctPaste && corrected) done();
  };
  const moveCursor = (direction: -1 | 1) => {
    const [start, end] = selection;
    const current = start === end
      ? start
      : direction < 0 ? Math.min(start, end) : Math.max(start, end);
    const next = Math.max(0, Math.min(text.length, current + direction));
    if (start === end && next === current) {
      setFeedback(direction < 0 ? 'Kursor çap çetda turibdi; avval matn kiriting.' : 'Kursor öng çetda turibdi; avval matn kiriting.');
      return;
    }
    setSelection([next, next]);
    input.current?.setSelectionRange(next, next);
    record('cursor', 4);
    setFeedback(direction < 0 ? 'Kursor çapga siljidi.' : 'Kursor öngga siljidi.');
  };
  const trackSelection = (field: HTMLTextAreaElement, second = false) => {
    const start = Math.min(field.selectionStart, field.selectionEnd);
    const end = Math.max(field.selectionStart, field.selectionEnd);
    if (second) {
      setSecondSelection([field.selectionStart, field.selectionEnd]);
      return;
    }
    setSelection([field.selectionStart, field.selectionEnd]);
    if (mode === 'editing') {
      const first = text.indexOf('dars');
      const duplicate = first < 0 ? -1 : text.indexOf('dars', first + 4);
      if (duplicate >= 0 && start <= duplicate && end >= duplicate + 4) {
        setRepeatedWordSelected(true);
      }
    }
  };
  const textarea = (value: string, onChange: (value: string) => void, ref: React.RefObject<HTMLTextAreaElement | null>, label: string, onSelect: (field: HTMLTextAreaElement) => void) => <textarea aria-label={label} ref={ref} value={value} onChange={(event) => onChange(event.target.value)} onSelect={(event) => onSelect(event.currentTarget)} className="form-input min-h-20 w-full resize-y px-3 py-2" />;
  if (mode === 'basics') return <div className="space-y-3">
    <p className="text-sm font-semibold text-ink">Space, Shift, Tab va yönaliş tugmalarini vazifaga mos sinang.</p>
    {textarea(text, setText, input, 'Birinçi maydon', (field) => trackSelection(field))}
    {textarea(secondText, setSecondText, secondInput, 'Keyingi maydon', (field) => trackSelection(field, true))}
    <div className="flex flex-wrap gap-2">
      <StageButton onClick={() => { insert(' '); record('space', 4); setFeedback('Böş joy kiritildi.'); }}>Space</StageButton>
      <StageButton onClick={() => { setPendingShift(true); setFeedback('Endi bitta harfni tanlang.'); }}>Shift</StageButton>
      <StageButton onClick={() => { const uppercase = pendingShift; insert(uppercase ? 'A' : 'a'); setPendingShift(false); setFeedback(uppercase ? 'Shift bilan katta A kiritildi.' : 'Katta harf uçun avval Shiftni bosing.'); if (uppercase) record('shift', 4); }}>A / a</StageButton>
      <StageButton onClick={() => moveCursor(-1)}>← kursor</StageButton>
      <StageButton onClick={() => moveCursor(1)}>→ kursor</StageButton>
      <StageButton onClick={() => { record('tab', 4); setFeedback('Keyingi maydon faollaşdi.'); secondInput.current?.focus(); }}>Tab: keyingi maydon</StageButton>
    </div>
    <p className="text-xs text-slatefine" aria-live="polite">Bajarildi: {used.length}/4 · {feedback || 'Törtta vazifani bajaring.'}</p>
  </div>;
  if (mode === 'shortcuts') return <div className="space-y-3">
    <p className="text-sm font-semibold text-ink">Har bir yorliqni virtual oynada sinang; Windows+L haqiqiy qurilmani qulflamaydi.</p>
    {textarea(text, setText, input, 'Saqlanadigan va nusxalanadigan matn', (field) => trackSelection(field))}
    <div className="flex flex-wrap gap-2">
      <StageButton onClick={() => { setSaved(true); setFeedback('Matn virtual hujjatga saqlandi.'); record('save', 4); }}>Ctrl+S: saqlaş</StageButton>
      <StageButton onClick={() => selectAll()}>Ctrl+A: tanlaş</StageButton>
      <StageButton onClick={() => { if (copySelection()) record('copy', 4); }}>Ctrl+C: nusxalaş</StageButton>
      <StageButton onClick={() => { const next = activeWindow === 'Dars.docx' ? 'Hisobot.docx' : 'Dars.docx'; setActiveWindow(next); setFeedback(`Faol oyna: ${next}`); record('alt_tab', 4); }}>Alt+Tab: oynani almaştiriş</StageButton>
      <StageButton onClick={() => { setLocked(true); setFeedback('Virtual qurilma qulflandi.'); record('lock', 4); }}>Windows+L: qulflaş</StageButton>
    </div>
    {saved && <p>Maktab loyihasi.docx virtual hujjati saqlandi.</p>}
    <p className="text-xs text-slatefine">Faol oyna: {activeWindow} · Qurilma holati: {locked ? 'Qulflangan' : 'Oçiq'}</p>
    <p className="text-xs text-slatefine" aria-live="polite">{feedback || `Saqlaş, nusxalaş, oynani almaştiriş va qulflaşni bajaring (${used.length}/4).`}</p>
  </div>;
  if (mode === 'editing') return <div className="space-y-3">
    <p className="text-sm font-semibold text-ink">Takroriy sözni belgilang va Backspace yoki Delete bilan olib taşlang.</p>
    {textarea(text, (next) => correctText(next), input, 'Xatoli jumla', (field) => trackSelection(field))}
    {textarea(secondText, setSecondText, secondInput, 'Töğri jumlani pastga qöying', (field) => trackSelection(field, true))}
    <div className="flex flex-wrap gap-2">
      <StageButton onClick={chooseDuplicate}>Takroriy “dars”ni belgilang</StageButton>
      <StageButton onClick={() => deleteSelection(true)}>Backspace</StageButton>
      <StageButton onClick={() => deleteSelection(false)}>Delete</StageButton>
      <StageButton onClick={() => { selectAll(); setFeedback('Töğri jumla belgilandi.'); }}>Ctrl+A: jumlani tanlaş</StageButton>
      <StageButton onClick={() => { copySelection(); }}>Ctrl+C: nusxalaş</StageButton>
      <StageButton disabled={!clipboard} onClick={() => { insert(clipboard, true); const next = `${secondText.slice(0, secondSelection[0])}${clipboard}${secondText.slice(secondSelection[1])}`; completeEditIfReady(next.trim() === 'Bugun dars boşlandi'); }}>Ctrl+V: pastga qöyiş</StageButton>
    </div>
    <p className="text-xs text-slatefine" aria-live="polite">{feedback || 'Avval jumlani töğrilang, keyin töliq belgilang va nusxalang.'}</p>
  </div>;
  return <div role="group" aria-label="Klaviatura maşqi" tabIndex={0} onKeyDownCapture={(event) => {
    if (event.repeat) return;
    if (event.key === 'Control') { setCtrlPressed(true); record('ctrl'); }
    if (event.key === 'Alt') { setAltPressed(true); record('alt'); }
  }} onKeyUpCapture={(event) => {
    if (event.key === 'Control') setCtrlPressed(false);
    if (event.key === 'Alt') setAltPressed(false);
  }} className="space-y-3">
    <label className="block text-sm font-semibold text-ink" htmlFor="computer-keyboard-text">Matnni şu xavfsiz maydonda tahrirlang</label>
    <textarea id="computer-keyboard-text" ref={input} value={text} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => {
      if (event.key === 'Shift') record('shift');
      if (event.key === 'Enter') record('enter');
      if (event.key === 'Backspace') record('backspace');
      if (event.key === 'Delete') record('delete');
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c') { setClipboard(text.slice(event.currentTarget.selectionStart, event.currentTarget.selectionEnd)); record('copy'); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') record('paste');
    }} className="form-input min-h-20 w-full resize-y px-3 py-2" />
    <div className="flex flex-wrap gap-2">
      <StageButton onClick={() => { setShift((current) => !current); record('shift'); }}>Shift</StageButton>
      <StageButton pressed={ctrlPressed} onClick={() => { setCtrlPressed((current) => !current); record('ctrl'); }}>Ctrl</StageButton>
      <StageButton pressed={altPressed} onClick={() => { setAltPressed((current) => !current); record('alt'); }}>Alt</StageButton>
      <StageButton onClick={() => { insert(shift ? 'A' : 'a'); record('type'); setShift(false); }}>A / a</StageButton>
      <StageButton onClick={() => { insert('\n'); record('enter'); }}>Enter</StageButton>
      <StageButton onClick={() => { setText((current) => current.slice(0, -1)); record('backspace'); }}>Backspace</StageButton>
      <StageButton onClick={() => { const field = input.current; if (field) setText((current) => current.slice(0, field.selectionStart ?? current.length) + current.slice(field.selectionEnd ?? current.length)); record('delete'); }}>Delete</StageButton>
      <StageButton onClick={() => { const field = input.current; setClipboard(field ? text.slice(field.selectionStart, field.selectionEnd) : text); record('copy'); }}>Nusxa oliş</StageButton>
      <StageButton onClick={() => { if (clipboard) insert(clipboard); record('paste'); }} disabled={!clipboard}>Joylaştiriş</StageButton>
    </div>
    <p className="text-xs text-slatefine" aria-live="polite">Tugmalarni siçqonça bilan bosing yoki maydon içida klaviaturadan foydalaning. Maşq bajarildi: {used.length}/3 amal.</p>
  </div>;
}

interface VirtualFile { id: number; name: string; folder: string; deleted: boolean; }
function FilePractice({ activity, done }: { activity: ActivityData; done: (value: string) => void }) {
  const task = normalizeTask(activity.task);
  const plannedActions = [
    ...( /papk.{0,24}(yar|tuz)|yangi papka/.test(task) ? ['create'] : []),
    ...( /qidir|topib|find|qaysi papkada/.test(task) ? ['find'] : []),
    ...( /nomini|nomini o‘zgart|rename/.test(task) ? ['rename'] : []),
    ...( /zip|arxiv/.test(task) ? ['zip'] : []),
    ...( /nusxa|copy|usb|zaxira/.test(task) ? ['copy'] : []),
    ...( /recycle bin|savat/.test(task) ? ['delete', 'restore'] : /o‘chir|o'chir|delete/.test(task) ? ['delete'] : []),
    ...( /qaytar|tikla|restore/.test(task) && !/recycle bin|savat/.test(task) ? ['restore'] : []),
    ...( /ko‘chir|ko'chir|joyla|move/.test(task) ? ['move'] : []),
  ];
  const actions = [...new Set(plannedActions)];
  if (actions.length === 0) actions.push('find');
  const [folders, setFolders] = useState(['Maktab', 'Maktab > Tarix', 'Hujjatlar', 'Yuklamalar', 'Savat', 'Zaxira', 'USB']);
  const [files, setFiles] = useState<VirtualFile[]>([
    { id: 1, name: 'dars.txt', folder: 'Maktab', deleted: false },
    { id: 2, name: 'hisobot.docx', folder: 'Maktab', deleted: false },
    { id: 3, name: 'Jadval_may.xlsx', folder: 'Yuklamalar', deleted: false },
    { id: 4, name: 'Hisobot.docx', folder: 'Hujjatlar', deleted: false },
    { id: 5, name: 'Rasm.png', folder: 'Hujjatlar', deleted: false },
    { id: 6, name: 'Eski nusxa.docx', folder: 'Savat', deleted: true },
    { id: 7, name: 'topshiriq.docx', folder: 'Yuklamalar', deleted: false },
  ]);
  const [selectedId, setSelectedId] = useState(() => /jadval_may/.test(task) ? 3 : /recycle bin|hisobot\.docx.*qaytar|hisobot\.docx.*savat/.test(task) ? 4 : /topshiriq\.docx/.test(task) ? 7 : /rasm\.png/.test(task) ? 5 : 1);
  const [folderName, setFolderName] = useState(() => /tarix/.test(task) ? 'Maktab > Tarix' : /informatika/.test(task) ? 'Maktab > Informatika' : 'Informatika');
  const [newName, setNewName] = useState('mavzu');
  const [folder, setFolder] = useState(() => /usb/.test(task) ? (/zip|arxiv/.test(task) ? 'Hujjatlar' : 'USB') : /zaxira/.test(task) ? 'Zaxira' : /recycle bin|restore/.test(task) ? 'Maktab' : /tarix/.test(task) ? 'Maktab > Tarix' : 'Hujjatlar');
  const [stepIndex, setStepIndex] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [search, setSearch] = useState(() => /jadval_may/.test(task) ? 'Jadval_may.xlsx' : '');
  const selected = files.find((file) => file.id === selectedId);
  const operation = actions[stepIndex];
  const currentFolderFiles = files.filter((file) => file.folder === folder && !file.deleted);
  const perform = () => {
    const file = selected;
    if (operation === 'create') {
      if (!folderName.trim()) { setFeedback('Yangi papka nomini kiriting.'); return; }
      if (!folders.includes(folderName.trim())) setFolders((current) => [...current, folderName.trim()]);
      setFolder(folderName.trim());
      setFeedback(`${folderName.trim()} papkasi yaratildi.`);
    } else if (operation === 'restore' && file?.deleted) {
      setFiles((current) => current.map((item) => item.id === file.id ? { ...item, deleted: false, folder } : item)); setFeedback(`${file.name} qaytarildi.`);
    } else if (operation === 'delete' && file && !file.deleted) {
      setFiles((current) => current.map((item) => item.id === file.id ? { ...item, folder: 'Savat', deleted: true } : item)); setFeedback(`${file.name} Savatga köçirildi.`);
    } else if (operation === 'rename' && file && newName.trim()) {
      const extension = file.name.includes('.') ? `.${file.name.split('.').at(-1)}` : '';
      setFiles((current) => current.map((item) => item.id === file.id ? { ...item, name: `${newName.trim()}${extension}` } : item)); setFeedback(`${file.name} nomi yangilandi.`);
    } else if ((operation === 'move' || operation === 'copy') && file && !file.deleted) {
      if (operation === 'move') setFiles((current) => current.map((item) => item.id === file.id ? { ...item, folder } : item));
      else setFiles((current) => [...current, { ...file, id: Math.max(0, ...current.map((item) => item.id)) + 1, name: `Nusxa (${file.name})`, folder }]);
      setFeedback(operation === 'move' ? `${file.name} ${folder} papkasiga köçirildi.` : `${file.name} uçun ${folder} papkasida nusxa yaratildi.`);
    } else if (operation === 'zip' && currentFolderFiles.length) {
      const id = Math.max(0, ...files.map((item) => item.id)) + 1;
      setFiles((current) => [...current, { id, name: 'topshiriq.zip', folder, deleted: false }]);
      setSelectedId(id);
      if (/usb/.test(task)) setFolder('USB');
      setFeedback(`${currentFolderFiles.length} ta fayl topşiriq.zip içiga jamlandi.`);
    } else if (operation === 'find' && files.some((item) => item.name.toLowerCase() === search.trim().toLowerCase() && !item.deleted)) {
      const found = files.find((item) => item.name.toLowerCase() === search.trim().toLowerCase() && !item.deleted);
      if (found) { setSelectedId(found.id); setFolder(found.folder); setFeedback(`${found.name} ${found.folder} papkasidan topildi.`); }
    } else {
      setFeedback(operation === 'restore' ? 'Tiklaş uçun Savatdagi faylni tanlang.' : 'Amalni bajariş uçun mos fayl va papkani tanlang.');
      return;
    }
    const nextIndex = stepIndex + 1;
    setStepIndex(nextIndex);
    if (nextIndex >= actions.length) done(operation);
  };
  const labels: Record<string, string> = { create: 'Yangi papka yaratiş', find: 'Faylni topiş', rename: 'Tanlangan fayl nomini özgartiriş', move: 'Faylni papkaga köçiriş', copy: 'Fayldan nusxa oliş', delete: 'Faylni Savatga yuboriş', restore: 'Savatdagi faylni tiklaş', zip: 'Tanlangan papkani ZIP qiliş' };
  return <div className="space-y-3">
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,.7fr)]">
      <div className="min-w-0 rounded-lg border border-hairline">
        <p className="border-b border-hairline bg-sand px-3 py-2 text-sm font-semibold">Virtual File Explorer</p>
        <ul className="divide-y divide-hairline">
            {files.map((file) => <li key={file.id} className="flex items-center gap-2 px-3 py-2">
            <button type="button" aria-pressed={selectedId === file.id} onClick={() => setSelectedId(file.id)} className="min-h-10 min-w-0 flex-1 break-words rounded px-2 text-left text-sm text-ink hover:bg-sand focus-visible:outline-2 focus-visible:outline-brand">{file.deleted ? 'Savat / ' : `${file.folder} / `}{file.name}</button>
          </li>)}
        </ul>
      </div>
      <div className="space-y-3">
        <p className="text-xs font-semibold text-brand-dark">Bosqiç {Math.min(stepIndex + 1, actions.length)}/{actions.length}: {labels[operation]}</p>
        <label className="block text-xs font-semibold text-ink" htmlFor="computer-file-folder">Maqsad papka yoki yangi nom
          <select id="computer-file-folder" className="form-input mt-1 min-h-11 w-full px-3" value={folder} onChange={(event) => setFolder(event.target.value)}>{folders.map((name) => <option key={name}>{name}</option>)}</select>
        </label>
        {(operation === 'create' || operation === 'rename') && <label className="block text-xs font-semibold text-ink" htmlFor="computer-file-name">{operation === 'create' ? 'Papka nomi' : 'Fayl nomi'}
          <input id="computer-file-name" className="form-input mt-1 min-h-11 w-full px-3" value={operation === 'create' ? folderName : newName} onChange={(event) => operation === 'create' ? setFolderName(event.target.value) : setNewName(event.target.value)} />
        </label>}
        {(operation === 'find' || operation === 'create') && <label className="block text-xs font-semibold text-ink" htmlFor="computer-file-search">{operation === 'find' ? 'Qidiriladigan nom' : 'Köçiriladigan faylni qidiring'}<input id="computer-file-search" className="form-input mt-1 min-h-11 w-full px-3" value={search} onChange={(event) => setSearch(event.target.value)} /></label>}
        <p className="text-sm font-medium text-slatefine">Topşiriq: {activity.task}</p>
        <p role="status" aria-live="polite" className="text-xs text-slatefine">{feedback || 'Har bir qadamdan keyin virtual papka röyxatini tekşiring.'}</p>
        {stepIndex < actions.length && <StageButton onClick={perform}>{labels[operation]}</StageButton>}
      </div>
    </div>
    <p className="text-xs text-slatefine" aria-live="polite">Bu sinov File Explorer içida işlaydi; qurilmangizdagi fayllarga tegmaydi.</p>
  </div>;
}

function SpreadsheetPractice({ lessonId, done }: { lessonId: string; done: () => void }) {
  const [costs, setCosts] = useState(['12000', '8000', '5000', '4000', '6000']);
  const [sumFormula, setSumFormula] = useState('');
  const [averageFormula, setAverageFormula] = useState('');
  const [sumResult, setSumResult] = useState<number | null>(null);
  const [averageResult, setAverageResult] = useState<number | null>(null);
  const [sortChoice, setSortChoice] = useState('');
  const [category, setCategory] = useState('');
  const [chartTitle, setChartTitle] = useState('');
  const numericCosts = costs.map((value) => Number(value));
  const costsReady = costs.every((value) => value.trim() !== '' && Number(value) > 0);

  if (lessonId === 'lesson_computer_08_04') {
    const labels = ['Bozor', 'Yöl kira', 'Kitob'];
    return <div className="max-w-md space-y-3"><p className="text-sm text-slatefine">Har xarajatni alohida qatorga kiriting (söm).</p>
      <table className="w-full border-collapse text-sm"><caption className="bg-sand px-3 py-2 text-left font-semibold">Oila xarajatlari</caption><tbody>{labels.map((label, index) => <tr key={label} className="border-t border-hairline"><th scope="row" className="bg-canvas px-3 py-2 text-left font-medium">{label}</th><td className="px-2 py-1"><label className="sr-only" htmlFor={`expense-${index}`}>{label} summasi</label><input id={`expense-${index}`} className="form-input min-h-10 w-full px-2" inputMode="numeric" value={costs[index]} onChange={(event) => setCosts((current) => current.map((item, row) => row === index ? event.target.value.replace(/\D/g, '') : item))} /></td></tr>)}</tbody></table>
      <StageButton disabled={!costs.slice(0, 3).every((value) => value.trim() && Number(value) > 0)} onClick={done}>Uç xarajat qatorini tekşiriş</StageButton>
      <p className="text-xs text-slatefine">Uç turdagi xarajat alohida kataklarda kiritildi.</p>
    </div>;
  }

  if (lessonId === 'lesson_computer_08_05') {
    const total = numericCosts.reduce((sum, item) => sum + item, 0);
    const average = costs.length ? total / costs.length : 0;
    const normalized = (formula: string) => formula.replace(/\s+/g, '').toLocaleUpperCase('uz');
    const sumFormulaOk = ['=SUM(B2:B6)', '=СУММ(B2:B6)'].includes(normalized(sumFormula));
    const averageFormulaOk = ['=AVERAGE(B2:B6)', '=СРЗНАЧ(B2:B6)'].includes(normalized(averageFormula));
    const checkSum = () => {
      if (!costsReady) return;
      if (sumFormulaOk) { setSumResult(total); if (averageResult !== null) done(); }
      else setSumResult(null);
    };
    const checkAverage = () => {
      if (!costsReady) return;
      if (averageFormulaOk) { setAverageResult(average); if (sumResult !== null) done(); }
      else setAverageResult(null);
    };
    return <div className="space-y-3"><p className="text-sm text-slatefine">Beşta xayoliy xarajatni kiriting, keyin jami va örtaça uçun formulalarni bajaring. Rus Excel’da СУММ va СРЗНАЧ nomlari işlatilişi mumkin.</p>
      <div className="max-w-md overflow-hidden rounded-lg border border-hairline"><table className="w-full border-collapse text-sm"><caption className="bg-sand px-3 py-2 text-left font-semibold">B2:B6 xarajatlar (söm)</caption><tbody>{['Bozor', 'Yöl', 'Kitob', 'Dori', 'Boşqa'].map((label, index) => <tr key={label} className="border-t border-hairline"><th scope="row" className="bg-canvas px-3 py-2 text-left font-medium">{label}</th><td className="px-2 py-1"><label className="sr-only" htmlFor={`formula-cost-${index}`}>{label} summasi</label><input id={`formula-cost-${index}`} className="form-input min-h-10 w-full px-2" inputMode="numeric" value={costs[index]} onChange={(event) => { const value = event.target.value.replace(/\D/g, ''); setCosts((current) => current.map((item, row) => row === index ? value : item)); setSumResult(null); setAverageResult(null); }} /></td></tr>)}</tbody></table></div>
      <div className="grid max-w-xl gap-3 sm:grid-cols-2"><div className="space-y-2"><label className="block text-sm font-semibold text-ink" htmlFor="computer-sum-formula">Jami formulasi<input id="computer-sum-formula" className="form-input mt-1 min-h-11 w-full px-3 font-mono" value={sumFormula} onChange={(event) => { setSumFormula(event.target.value); setSumResult(null); }} placeholder="=SUM(B2:B6)" /></label><StageButton onClick={checkSum}>SUM ni hisoblaş</StageButton>{sumResult !== null && <p role="status" className="text-sm font-semibold text-brand-dark">Jami: {sumResult.toLocaleString('uz-UZ')} söm</p>}{sumFormula && !sumFormulaOk && <p className="text-xs text-slatefine">Formula xato. Masalan: =SUM(B2:B6) yoki =СУММ(B2:B6).</p>}</div>
        <div className="space-y-2"><label className="block text-sm font-semibold text-ink" htmlFor="computer-average-formula">Örtaça formulasi<input id="computer-average-formula" className="form-input mt-1 min-h-11 w-full px-3 font-mono" value={averageFormula} onChange={(event) => { setAverageFormula(event.target.value); setAverageResult(null); }} placeholder="=AVERAGE(B2:B6)" /></label><StageButton onClick={checkAverage}>AVERAGE ni hisoblaş</StageButton>{averageResult !== null && <p role="status" className="text-sm font-semibold text-brand-dark">Örtaça: {averageResult.toLocaleString('uz-UZ')} söm</p>}{averageFormula && !averageFormulaOk && <p className="text-xs text-slatefine">Formula xato. Masalan: =AVERAGE(B2:B6) yoki =СРЗНАЧ(B2:B6).</p>}</div></div>
      <p className="text-xs text-slatefine">Formula qurilmangizdagi hujjatga ta’sir qilmaydi. Natijani taxminan tekşiring: 12 000 + 8 000 + 5 000 + 4 000 + 6 000 = 35 000; örtaça 7 000.</p>
    </div>;
  }

  if (lessonId === 'lesson_computer_08_06') {
    const rows = [{ category: 'Bozor', value: 12000 }, { category: 'Yöl', value: 8000 }, { category: 'Kitob', value: 5000 }, { category: 'Bozor', value: 6000 }];
    const marketTotal = rows.filter((row) => row.category === category).reduce((sum, row) => sum + row.value, 0);
    const complete = sortChoice === '12000' && category === 'Bozor' && chartTitle.trim().length > 0;
    return <div className="max-w-xl space-y-3"><div className="overflow-hidden rounded-lg border border-hairline"><table className="w-full border-collapse text-sm"><caption className="bg-sand px-3 py-2 text-left font-semibold">Oylik xarajatlar (söm)</caption><tbody>{rows.map((row, index) => <tr key={`${row.category}-${index}`} className="border-t border-hairline"><th scope="row" className="px-3 py-2 text-left font-medium">{row.category}</th><td className="px-3 py-2">{row.value.toLocaleString('uz-UZ')}</td></tr>)}</tbody></table></div>
    <fieldset className="space-y-2"><legend className="text-sm font-semibold text-ink">1. Eng katta xarajatni tanlang</legend><div className="flex flex-wrap gap-2">{rows.map((row, index) => <StageButton key={index} pressed={sortChoice === String(row.value)} onClick={() => setSortChoice(String(row.value))}>{row.category}: {row.value.toLocaleString('uz-UZ')}</StageButton>)}</div>{sortChoice && <p role="status" className="text-xs text-slatefine">{sortChoice === '12000' ? 'Töğri: Bozor 12 000 söm. Bu eng katta xarajat.' : 'Eng katta xarajatni qayta tekşiring.'}</p>}</fieldset>
      <label className="block text-sm font-semibold text-ink" htmlFor="computer-market-filter">2. Kategoriyani filtrlang<select id="computer-market-filter" className="form-input mt-1 min-h-11 w-full max-w-xs px-3" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">Kategoriya tanlang</option><option>Bozor</option><option>Yöl</option><option>Kitob</option></select></label>
      {category && <p className="text-sm text-slatefine">Filtrlangan {category} qatori: {rows.filter((row) => row.category === category).map((row) => row.value.toLocaleString('uz-UZ')).join(', ')}. Jami: {marketTotal.toLocaleString('uz-UZ')} söm.</p>}
      <label className="block text-sm font-semibold text-ink" htmlFor="computer-chart-title">3. Diagrammaga sarlavha bering<input id="computer-chart-title" className="form-input mt-1 min-h-11 w-full max-w-md px-3" value={chartTitle} onChange={(event) => setChartTitle(event.target.value)} placeholder="Masalan: Oylik xarajatlar" /></label>
      {category && chartTitle.trim() && <div role="img" aria-label={`${chartTitle}: ${category} jami ${marketTotal} söm`} className="rounded-lg border border-hairline bg-paper p-3"><p className="text-sm font-semibold text-ink">{chartTitle}</p><div className="mt-2 flex items-end gap-3 border-b border-hairline pb-1"><div className="min-h-8 w-20 rounded-t bg-brand/70" style={{ height: `${Math.max(16, marketTotal / 300)}px` }} /><span className="text-xs text-slatefine">{category}: {marketTotal.toLocaleString('uz-UZ')} söm</span></div></div>}
      <StageButton disabled={!complete} onClick={done}>Saralaş, filtr va diagrammani tekşiriş</StageButton>
    </div>;
  }

  return <p className="text-sm text-slatefine">Bu jadval maşqi uçun topşiriq topilmadi.</p>;
}

const phishingClues = [
  { id: 'sender', text: 'Yuboruvçi manzili rasmiy manzilga öxşamaydi.' },
  { id: 'urgency', text: 'Xabar darhol parolni kiritişni talab qiladi.' },
  { id: 'link', text: 'Havola taniş bölmagan example.com sahifasiga boradi.' },
];
function PhishingPractice({ done }: { done: () => void }) {
  const [selected, setSelected] = useState<string[]>([]);
  const check = () => { if (phishingClues.every((item) => selected.includes(item.id))) done(); };
  return <div className="space-y-3">
    <article className="max-w-xl rounded-lg border border-hairline bg-canvas p-4">
      <p className="text-xs text-slatefine">Yuboruvçi: support@account-update.example</p>
      <p className="mt-2 font-semibold text-ink">AKKAUNTINGIZ BUGUN YOPILADI. Parolingizni tekşiriş uçun havolani bosing.</p>
      <p className="mt-2 break-words text-sm text-brand-dark">https://account-update.example/verify</p>
    </article>
    <fieldset className="space-y-2"><legend className="text-sm font-semibold text-ink">Şubhali belgilarni belgilang</legend>
      {phishingClues.map((clue) => <label key={clue.id} className="flex min-h-11 items-start gap-2 text-sm text-ink"><input className="mt-1 size-4 accent-brand" type="checkbox" checked={selected.includes(clue.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, clue.id] : current.filter((id) => id !== clue.id))} />{clue.text}</label>)}
    </fieldset>
    <StageButton onClick={check}>Belgilarni tekşiriş ({selected.length}/3)</StageButton>
  </div>;
}

function SecurityPractice({ done }: { done: () => void }) {
  const [choice, setChoice] = useState('');
  const options = [
    { value: 'weak', label: 'kitob123', strong: false },
    { value: 'reuse', label: 'Aziza2026', strong: false },
    { value: 'strong', label: 'Tonggi yomğir • 4 daftar • 2 yöl', strong: true },
  ];
  return <div className="space-y-2">
    <p className="text-sm text-slatefine">Şaxsiy parolingizni yozmang. Quyidagi uydirma misollardan xavfsizroqini tanlang.</p>
    {options.map((option) => <label key={option.value} className="flex min-h-11 items-center gap-2 rounded-lg border border-hairline px-3 text-sm text-ink"><input type="radio" name="sample-password" checked={choice === option.value} onChange={() => setChoice(option.value)} />{option.label}</label>)}
    <StageButton onClick={() => { if (options.find((item) => item.value === choice)?.strong) done(); }} disabled={!choice}>Tanlovni baholaş</StageButton>
  </div>;
}

function EmailPractice({ lessonId, done }: { lessonId: string; done: () => void }) {
  const [subject, setSubject] = useState('Tarix loyihasi uçun 2 kun qöşimça muddat');
  const [body, setBody] = useState('');
  const [feedback, setFeedback] = useState('');
  const isExtensionRequest = lessonId === 'lesson_computer_07_02';
  const hasDate = /\b\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?\b|\b\d{1,2}\s+(?:yanvar|fevral|mart|aprel|may|iyun|iyul|avgust|sentabr|oktabr|noyabr|dekabr)\b/i.test(body);
  const isComplete = isExtensionRequest
    ? subject.trim().toLocaleLowerCase('uz') === 'tarix loyihasi uçun 2 kun qöşimça muddat' && body.trim().length >= 30 && hasDate
    : subject.trim().length > 0 && body.trim().length >= 20;
  return <form className="max-w-xl space-y-2" onSubmit={(event) => { event.preventDefault(); if (isComplete) done(); }}>
    <label className="block text-xs font-semibold text-ink">Qabul qiluvçi<input className="form-input mt-1 min-h-11 w-full px-3" value="oqituvchi@example.edu" readOnly /></label>
    <label className="block text-xs font-semibold text-ink">Mavzu<input className="form-input mt-1 min-h-11 w-full px-3" value={subject} onChange={(event) => { setSubject(event.target.value); setFeedback(''); }} /></label>
    <label className="block text-xs font-semibold text-ink">Xabar<textarea className="form-input mt-1 min-h-24 w-full px-3 py-2" value={body} onChange={(event) => { setBody(event.target.value); setFeedback(''); }} placeholder={isExtensionRequest ? 'Muloyim salom yozing, sababni tuşuntiring va yangi sanani kiriting (masalan, 15.12.2026).' : 'Xabaringizni yozing.'} /></label>
    {isExtensionRequest && <p className="text-xs text-slatefine">Xabarda sabab va yangi topşiriş sanasi bölişi kerak.</p>}
    {!isExtensionRequest && <label className="flex min-h-11 items-center gap-2 text-sm text-ink"><input type="checkbox" />Misol uçun `Matn.docx` faylini biriktiriş</label>}
    <StageButton onClick={() => { if (isComplete) { setFeedback('Xat simulyatsiyada yuborişga tayyor.'); done(); } else setFeedback(isExtensionRequest ? 'Mavzuni tekşiring; xabarga sabab va aniq yangi sana kiriting.' : 'Mavzu va xabarni töldiring.'); }}>{isExtensionRequest ? 'Sörov xatini tekşiriş' : 'Xatni xavfsiz simulyatsiyada yuboriş'}</StageButton>
    {feedback && <p role="status" className="text-xs text-slatefine">{feedback}</p>}
    <p className="text-xs text-slatefine">Bu maşq faqat simulyatsiya; haqiqiy xat yuborilmaydi.</p>
  </form>;
}

function SharingPractice({ activity, done }: { activity: ActivityData; done: () => void }) {
  const [permission, setPermission] = useState('viewer');
  const [shared, setShared] = useState(false);
  const [permissions, setPermissions] = useState<Record<string, string>>({});
  const groupProject = normalizeTask(activity.task).includes('uch guruhdosh');
  if (groupProject) {
    const recipients = [
      { id: 'student-1', label: 'Guruhdoş 1', answer: 'editor' },
      { id: 'student-2', label: 'Guruhdoş 2', answer: 'editor' },
      { id: 'student-3', label: 'Guruhdoş 3', answer: 'editor' },
      { id: 'teacher', label: 'Ustoz', answer: 'commenter' },
      { id: 'public', label: 'Qolgan internet foydalanuvçilari', answer: 'restricted' },
    ];
    const correct = recipients.every((recipient) => permissions[recipient.id] === recipient.answer);
    return <div className="max-w-lg space-y-3">
      <p className="rounded-lg bg-sand px-3 py-2 text-sm text-ink">Fayl: Kitobxonlik_kuni.docx · uç guruhdoş, ustoz va qolgan foydalanuvçilar</p>
      {recipients.map((recipient) => <label key={recipient.id} className="block text-sm font-semibold text-ink">{recipient.label}
        <select aria-label={recipient.label} className="form-input mt-1 min-h-11 w-full px-3" value={permissions[recipient.id] ?? 'restricted'} onChange={(event) => setPermissions((current) => ({ ...current, [recipient.id]: event.target.value }))}>
          <option value="restricted">Yopiq / Restricted / Ограниченный доступ</option>
          <option value="viewer">Köruvçi / Viewer / Читатель</option>
          <option value="commenter">Izoh / Commenter / Комментатор</option>
          <option value="editor">Tahrir / Editor / Редактор</option>
        </select>
      </label>)}
      <StageButton disabled={!correct} onClick={() => { setShared(true); done(); }}>Ruxsatlarni tekşiriş</StageButton>
      {shared && <p role="status" className="text-sm text-brand-dark">Uç guruhdoş tahrirlaydi, ustoz izoh qoldiradi, qolganlar kira olmaydi.</p>}
    </div>;
  }
  return <div className="max-w-md space-y-3">
    <p className="rounded-lg bg-sand px-3 py-2 text-sm text-ink">Fayl: `Hisobot.docx` / oluvçi: `ustoz@example.edu`</p>
    <label className="block text-sm font-semibold text-ink">Ruxsat
      <select className="form-input mt-1 min-h-11 w-full px-3" value={permission} onChange={(event) => setPermission(event.target.value)}><option value="viewer">Köruvçi / Viewer / Читатель</option><option value="editor">Tahrirlovçi / Editor / Редактор</option></select>
    </label>
    <StageButton onClick={() => { setShared(true); if (permission === 'viewer') done(); }}>Ruxsat bilan ulaşiş</StageButton>
    {shared && <p role="status" className="text-sm text-brand-dark">Ulaşiş misol muhitida bajarildi. Haqiqiy fayl yoki manzil yuborilmadi.</p>}
  </div>;
}

function DocumentPractice({ lessonId, done }: { lessonId: string; done: () => void }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sectionOne, setSectionOne] = useState('');
  const [sectionTwo, setSectionTwo] = useState('');
  const [tableRows, setTableRows] = useState(['', '', '']);
  const [format, setFormat] = useState('DOCX');
  const [previewed, setPreviewed] = useState(false);
  const [saved, setSaved] = useState(false);
  const documentOne = lessonId === 'lesson_computer_08_01';
  const eventNotice = lessonId === 'lesson_computer_08_02';
  const application = lessonId === 'lesson_computer_08_03';
  const expectedTitle = documentOne ? 'Bahorgi sayohatga tayyorgarlik' : eventNotice ? 'Mahalla kitobxonlik kuni' : 'Kutubxonaga a’zo böliş arizasi';
  const canSave = documentOne
    ? title.trim().toLocaleLowerCase('uz') === expectedTitle.toLocaleLowerCase('uz') && body.trim().length >= 20 && format === 'DOCX'
    : eventNotice
      ? title.trim().toLocaleLowerCase('uz') === expectedTitle.toLocaleLowerCase('uz') && sectionOne.trim() && sectionTwo.trim() && tableRows.every((row) => row.trim())
      : title.trim().toLocaleLowerCase('uz') === expectedTitle.toLocaleLowerCase('uz') && body.trim().length > 20 && body.length <= 500;
  const previewPages = application && body.length <= 500 ? 1 : Math.max(1, Math.ceil(body.length / 500));
  const change = (setter: (value: string) => void) => (value: string) => { setter(value); setPreviewed(false); setSaved(false); };
  const save = () => {
    if (!canSave) return;
    if (application && (!previewed || previewPages !== 1)) return;
    setSaved(true);
    done();
  };
  return <div className="grid gap-3 sm:grid-cols-2">
    <div className="space-y-2"><label className="block text-sm font-semibold text-ink">Sarlavha<input className="form-input mt-1 min-h-11 w-full px-3" value={title} onChange={(event) => change(setTitle)(event.target.value)} placeholder={expectedTitle} /></label>
      {eventNotice ? <><label className="block text-sm font-semibold text-ink">Birinçi qisqa bölim<input className="form-input mt-1 min-h-11 w-full px-3" value={sectionOne} onChange={(event) => change(setSectionOne)(event.target.value)} placeholder="Sana va joy" /></label><label className="block text-sm font-semibold text-ink">Ikkinçi qisqa bölim<input className="form-input mt-1 min-h-11 w-full px-3" value={sectionTwo} onChange={(event) => change(setSectionTwo)(event.target.value)} placeholder="Dastur va aloqa" /></label><fieldset className="space-y-2"><legend className="text-sm font-semibold text-ink">Uç qatorli jadval mazmuni</legend>{tableRows.map((row, index) => <label key={index} className="block text-xs text-slatefine">Qator {index + 1}<input className="form-input mt-1 min-h-10 w-full px-3" value={row} onChange={(event) => setTableRows((current) => current.map((item, rowIndex) => rowIndex === index ? event.target.value : item))} /></label>)}</fieldset></>
        : <><label className="block text-sm font-semibold text-ink">Matn<textarea className="form-input mt-1 min-h-28 w-full px-3 py-2" value={body} onChange={(event) => change(setBody)(event.target.value)} placeholder={documentOne ? 'Sayohatga tayyorgarlik haqida qoralama yozing.' : 'Arizada ism, aloqa va kutubxonaga a’zo böliş sörovini yozing.'} /></label>{documentOne && <label className="block text-sm font-semibold text-ink">Saqlaş formati<select className="form-input mt-1 min-h-11 w-full px-3" value={format} onChange={(event) => { setFormat(event.target.value); setSaved(false); }}><option>DOCX</option><option>PDF</option></select></label>}{application && <><StageButton onClick={() => { if (canSave) setPreviewed(true); }}>Oldindan köriş / Print preview</StageButton><p role="status" className="text-xs text-slatefine">{previewed ? `Oldindan körildi: ${previewPages} sahifa.` : 'Eksportdan oldin sahifa soni va çetlarini tekşiring.'}</p></>}</>}
      <StageButton disabled={!canSave || (application && !previewed)} onClick={save}>{application ? 'PDF ga eksport qiliş' : 'Hujjatni tekşiriş va saqlaş'}</StageButton>
      {!canSave && <p className="text-xs text-slatefine">Sarlavhani, matnni va topşiriqdagi bölimlarni töldiring; 08_01 uçun DOCX tanlang.</p>}
    </div>
    <article className="min-h-36 rounded-lg border border-hairline bg-paper p-4" aria-label="Hujjat körinişi"><h4 className="text-lg font-bold text-ink">{title || expectedTitle}</h4>{eventNotice ? <><h5 className="mt-3 font-semibold text-ink">{sectionOne || 'Birinçi bölim'}</h5><h5 className="mt-2 font-semibold text-ink">{sectionTwo || 'Ikkinçi bölim'}</h5><table className="mt-2 w-full border-collapse text-sm"><tbody>{tableRows.map((row, index) => <tr key={index} className="border-t border-hairline"><td className="py-1">{row || `Jadval qatori ${index + 1}`}</td></tr>)}</tbody></table></> : <p className="mt-2 whitespace-pre-wrap text-sm text-graphite">{body || 'Matn şu yerda körinadi.'}</p>}{saved && <p className="mt-3 text-xs font-semibold text-brand-dark">Saqlangan: {title}.{application ? 'pdf' : format.toLocaleLowerCase('uz')}</p>}</article>
    <p className="text-xs text-slatefine">Hujjat faqat simulyatsiyada yaratiladi; fayl qurilmangizga yozilmaydi.</p>
  </div>;
}

function SlidesPractice({ done }: { done: () => void }) {
  const [title, setTitle] = useState('Navröz bayrami');
  const [bullets, setBullets] = useState('Kiriş\nMahalladagi an’ana\nTayyorgarlik\nTadbir rejasi\nXulosa');
  const [saved, setSaved] = useState(false);
  const slideTitles = bullets.split('\n').map((line) => line.trim()).filter(Boolean);
  return <div className="space-y-3">
    <label className="block max-w-md text-sm font-semibold text-ink">Taqdimot sarlavhasi<input className="form-input mt-1 min-h-11 w-full px-3" value={title} onChange={(event) => setTitle(event.target.value)} /></label>
    <label className="block max-w-md text-sm font-semibold text-ink">Beş slaydga bittadan asosiy fikr yozing<textarea className="form-input mt-1 min-h-32 w-full px-3 py-2" value={bullets} onChange={(event) => setBullets(event.target.value)} /></label>
    <div className="max-w-lg rounded-xl border border-hairline bg-canvas p-5"><h4 className="text-lg font-bold text-ink">{title}</h4><ol className="mt-2 list-decimal ps-5 text-sm text-graphite">{slideTitles.map((line, index) => <li key={index}>Slayd {index + 1}: {line}</li>)}</ol></div>
    <StageButton disabled={!title.trim() || slideTitles.length !== 5} onClick={() => { setSaved(true); done(); }}>Beş slaydli rejani saqlaş</StageButton>{saved && <p role="status" className="text-xs text-brand-dark">Beş slaydli reja virtual muhitda saqlandi.</p>}
  </div>;
}

function SearchPractice({ done }: { done: () => void }) {
  const [query, setQuery] = useState('Windows 11 faylni topiş');
  const [chosen, setChosen] = useState('');
  const results = [
    { domain: 'support.microsoft.com', label: 'Windows’da File Explorer bilan işlaş', reliable: true },
    { domain: 'example.com', label: 'Bepul yordamçi dastur: hoziroq yuklab oling', reliable: false },
    { domain: 'learn.microsoft.com', label: 'Windows hujjatlari va qöllanmalari', reliable: true },
  ];
  return <div className="space-y-2">
    <label className="block text-sm font-semibold text-ink">Qidiruv sörovi<input className="form-input mt-1 min-h-11 w-full max-w-lg px-3" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    <StageButton onClick={() => setChosen('')}>Qidiriş (namuna)</StageButton>
    <ul className="max-w-xl divide-y divide-hairline rounded-lg border border-hairline">{results.map((result) => <li key={result.domain}><button type="button" onClick={() => { setChosen(result.domain); if (result.reliable && query.trim()) done(); }} className="min-h-14 w-full px-3 py-2 text-left hover:bg-sand focus-visible:outline-2 focus-visible:outline-brand"><span className="block text-sm font-semibold text-brand-dark">{result.label}</span><span className="text-xs text-slatefine">{result.domain}</span></button></li>)}</ul>
    {chosen && <p className="text-xs text-slatefine" aria-live="polite">Manba: {chosen}. Natija tanlaşdan avval manzilni tekşiring.</p>}
  </div>;
}

function BrowserPractice({ activity, done }: { activity: ActivityData; done: () => void }) {
  const [address, setAddress] = useState('https://support.microsoft.com');
  const [opened, setOpened] = useState(false);
  const [tabs, setTabs] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState('');
  const [signedOut, setSignedOut] = useState(false);
  const [domain, setDomain] = useState('');
  const [verified, setVerified] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [uploadName, setUploadName] = useState('');
  const [uploadDestination, setUploadDestination] = useState('');
  const task = normalizeTask(activity.task);
  if (task.includes('bir tabda')) {
    const open = (tab: string) => setTabs((current) => current.includes(tab) ? current : [...current, tab]);
    return <div className="max-w-xl space-y-3">
      <p className="text-sm font-semibold text-ink">Virtual brauzer tablari</p>
      <div className="flex flex-wrap gap-2">
        <StageButton onClick={() => open('Maktab sayti')}>Maktab saytini birinçi tabda oçiş</StageButton>
        <StageButton disabled={!tabs.includes('Maktab sayti')} onClick={() => open('Luğat')}>Luğatni yangi tabda oçiş</StageButton>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Oçiq tablar">
        {tabs.map((tab) => <StageButton key={tab} pressed={activeTab === tab} onClick={() => setActiveTab(tab)}>{tab}</StageButton>)}
      </div>
      {activeTab === 'Luğat' && <p className="text-sm text-slatefine" role="status">Luğat tabida ekansiz. Maktab darsiga qaytiş uçun birinçi tabni tanlang.</p>}
      {tabs.length === 2 && activeTab === 'Maktab sayti' && <StageButton onClick={() => { setSignedOut(true); done(); }}>Umumiy kompyuterda hisobdan çiqiş</StageButton>}
      {signedOut && <p className="text-sm text-brand-dark" role="status">Ikki tab oçildi, maktab sahifasiga qaytdingiz va hisobdan çiqdingiz.</p>}
    </div>;
  }
  if (task.includes('mybank.uz')) {
    return <div className="max-w-xl space-y-3">
      <p className="text-sm text-ink">Sarlavhasi öxşaş ikki manzilni taqqoslang. Domen nomining özi bankka tegişli ekanini tasdiqlamaydi.</p>
      <label className="block text-sm font-semibold text-ink">Rasmiyligi tasdiqlanmagan manzil
        <select aria-label="Rasmiyligi tasdiqlanmagan manzil" className="form-input mt-1 min-h-11 w-full px-3" value={domain} onChange={(event) => { setDomain(event.target.value); setVerified(false); }}>
          <option value="">Manzilni tanlang</option>
          <option value="mybank.uz">mybank.uz</option>
          <option value="mybank-login-help.example">mybank-login-help.example</option>
        </select>
      </label>
      {domain && <p className="text-xs text-slatefine" role="status">{domain === 'mybank-login-help.example' ? 'Bu manzil rasmiyligi tekşirilmagan.' : '“.uz” domeni ham bankning rasmiy sayti ekanini özi tasdiqlamaydi.'}</p>}
      <StageButton disabled={domain !== 'mybank-login-help.example'} onClick={() => setVerified(true)}>Bank manzilini rasmiy manbadan mustaqil tekşiriş</StageButton>
      {verified && <><p className="text-sm text-brand-dark" role="status">Şubhali havolani oçmadingiz va rasmiy manzilni alohida tekşirdingiz.</p><StageButton onClick={done}>Tekşiruvni yakunlaş</StageButton></>}
    </div>;
  }
  if (task.includes('pdf topshiriq')) {
    return <div className="max-w-xl space-y-3">
      <p className="text-sm text-slatefine">Sinov brauzeri tarmoqdan heç narsa yuklamaydi. Fayllar faqat virtual muhitda körsatiladi.</p>
      {!downloaded ? <StageButton onClick={() => setDownloaded(true)}>Rasmiy portaldan topshiriq.pdf ni Yuklamalar papkasiga oliş</StageButton> : <>
        <p className="text-sm text-brand-dark" role="status">Yuklandi: Yuklamalar/topshiriq.pdf</p>
        <label className="block text-sm font-semibold text-ink">Yuklanadigan javob fayli
          <input className="form-input mt-1 min-h-11 w-full px-3" value={uploadName} onChange={(event) => setUploadName(event.target.value)} placeholder="Javob.docx" />
        </label>
        <label className="block text-sm font-semibold text-ink">Qabul qiluvçi joy
          <select aria-label="Qabul qiluvçi joy" className="form-input mt-1 min-h-11 w-full px-3" value={uploadDestination} onChange={(event) => setUploadDestination(event.target.value)}><option value="">Joyni tanlang</option><option value="course">Töğri kurs topşiriği</option><option value="public">Oçiq havola</option></select>
        </label>
        <StageButton disabled={!uploadName.trim() || uploadDestination !== 'course'} onClick={() => { setOpened(true); done(); }}>Javobni kurs portaliga yuklaş</StageButton>
        {opened && <p className="text-sm text-brand-dark" role="status">{uploadName} faqat sinovda kurs topşiriğiga yuklandi.</p>}
      </>}
    </div>;
  }
  return <div className="max-w-xl space-y-2">
    <label className="block text-sm font-semibold text-ink">Brauzer manzili<input className="form-input mt-1 min-h-11 w-full px-3" value={address} onChange={(event) => { setAddress(event.target.value); setOpened(false); }} /></label>
    <StageButton onClick={() => { try { const url = new URL(address); const safe = ['support.microsoft.com', 'learn.microsoft.com', 'support.google.com', 'support.mozilla.org'].includes(url.hostname); setOpened(safe); if (safe) done(); } catch { setOpened(false); } }}>Manzilni tekşiriş va oçiş</StageButton>
    <p role={opened ? 'status' : undefined} className="text-xs text-slatefine">{opened ? 'Rasmiy yordam manzili sinov brauzerida oçildi.' : 'Bu maşq internetga ulanmaydi va heç narsa yuklab olmaydi.'}</p>
  </div>;
}

function WindowPractice({ activity, done }: { activity: ActivityData; done: () => void }) {
  const [mode, setMode] = useState('Oddiy oyna');
  const [selection, setSelection] = useState('');
  const [query, setQuery] = useState('');
  const task = normalizeTask(activity.task);
  if (/tanaffusga|akkaunt topshirish|lock|sign out/.test(task)) {
    let prior: Record<string, string> = {};
    try { prior = JSON.parse(selection || '{}'); } catch { prior = {}; }
    const situations = [
      { id: 'break', text: 'Bir neça daqiqaga uzoqlaşasiz; ilova va iş oçiq qolsin.', answer: 'Lock' },
      { id: 'handoff', text: 'Umumiy kompyuterni boşqa öquvçiga topşirasiz.', answer: 'Sign out' },
      { id: 'end', text: 'Kunlik iş tugadi va hujjatlar saqlangan.', answer: 'Shut down' },
      { id: 'update', text: 'Windows yangilangaç qayta yuklaşni söradi.', answer: 'Restart' },
    ];
    return <fieldset className="space-y-2"><legend className="text-sm font-semibold text-ink">Vaziyatga mos quvvat yoki hisob amalini tanlang.</legend>{situations.map((item) => <div key={item.id} className="grid gap-2 rounded-lg border border-hairline p-3 sm:grid-cols-[minmax(0,1fr)_12rem]"><span className="text-sm text-ink">{item.text}</span><select aria-label={item.text} className="form-input min-h-10 px-2" value={prior[item.id] ?? ''} onChange={(event) => { const next = { ...prior, [item.id]: event.target.value }; setSelection(JSON.stringify(next)); if (situations.every((scenario) => next[scenario.id] === scenario.answer)) done(); }}><option value="">Amalni tanlang</option>{['Lock', 'Sign out', 'Shut down', 'Restart'].map((value) => <option key={value}>{value}</option>)}</select></div>)}</fieldset>;
  }
  if (/sound|зву|tovush/.test(task)) {
    const found = /^(sound|звук)$/i.test(query.trim());
    return <div className="max-w-md space-y-3"><div className="rounded-xl border border-hairline bg-paper p-3"><p className="mb-2 text-xs font-semibold text-slatefine">Settings / Параметры</p><label className="block text-sm font-semibold text-ink">Sozlama qidiruvi<input className="form-input mt-1 min-h-11 w-full px-3" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Sound / Звук" /></label>{found && <button type="button" onClick={done} className="mt-3 flex min-h-11 w-full items-center justify-between rounded-lg bg-sand px-3 text-left text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-brand">System &gt; Sound / Система &gt; Звук<span>Ovoz bölimini oçiş</span></button>}</div><p className="text-xs text-slatefine" aria-live="polite">Qidiruv tizim sozlamasini topişga yordam beradi; bu simulyatsiya Windows sozlamalarini özgartirmaydi.</p></div>;
  }
  if (/taskbar|start orqali|start menyusi/.test(task)) {
    const [started, setStarted] = [mode === 'Start oçiq', (value: boolean) => setMode(value ? 'Start oçiq' : 'Oddiy oyna')];
    return <div className="max-w-lg space-y-3"><div className="relative rounded-xl border border-hairline bg-canvas p-4"><p className="text-xs text-slatefine">Virtual Desktop</p><div className="mt-12 flex min-h-14 items-center justify-center gap-2 rounded-lg bg-sand px-3">{started && <button type="button" onClick={() => done()} className="min-h-10 rounded-lg bg-paper px-3 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-brand">Taskbarni topdim</button>}</div><div className="mt-2 flex min-h-12 items-center justify-center gap-2 border-t border-hairline pt-2"><button type="button" onClick={() => setStarted(true)} className="min-h-11 rounded-lg bg-brand px-3 text-sm font-semibold text-white">Start / Пуск</button><button type="button" onClick={() => setStarted(true)} className="min-h-11 rounded-lg bg-paper px-3 text-sm text-ink">Search / Поиск</button></div></div><p className="text-xs text-slatefine">Start orqali Settings/Параметрыni qidiring, söng ekran pastidagi Taskbar/Панель задачni körsating.</p></div>;
  }
  if (/scale|accessibility|magnifier|display/.test(task)) {
    return <div className="space-y-2"><p className="text-sm font-semibold text-ink">Matn kiçik. Doimiy kattaroq interfeys yoki vaqtinça lupa kerakmi?</p><label className="flex min-h-11 items-center gap-2 text-sm text-ink"><input type="radio" name="display-accessibility" checked={selection === 'scale'} onChange={() => setSelection('scale')} />Settings/Параметры &gt; System/Система &gt; Display/Дисплей &gt; Scale/Масштаб</label><label className="flex min-h-11 items-center gap-2 text-sm text-ink"><input type="radio" name="display-accessibility" checked={selection === 'magnifier'} onChange={() => setSelection('magnifier')} />Accessibility/Специальные возможности &gt; Magnifier/Экранная лупа</label><StageButton disabled={!selection} onClick={() => { if (selection === 'scale' || selection === 'magnifier') done(); }}>Mos variantni tanlaş</StageButton></div>;
  }
  return <div className="max-w-xl space-y-3">
    <p aria-live="polite" className="text-sm text-ink">Virtual oyna holati: <strong>{mode}</strong></p>
    <div className="flex flex-wrap gap-2">{['Alt+Tab / oynani almaştiriş', 'Maximize / kattalaştiriş', 'Restore / qaytariş', 'Çapga joylaş', 'Öngga joylaş'].map((action) => <StageButton key={action} onClick={() => { setMode(action); if (task.includes('yonma-yon') || task.includes('alt+tab')) done(); }}>{action}</StageButton>)}</div>
  </div>;
}

function AppPractice({ done }: { done: () => void }) {
  const [source, setSource] = useState('');
  const [installed, setInstalled] = useState(false);
  return <div className="max-w-lg space-y-3">
    <p className="text-sm text-slatefine">Misol dastur: `LibreOffice`. Yuklab olişni sinamaymiz; manbani tekşirişni maşq qilamiz.</p>
    <label className="block text-sm font-semibold text-ink">Manba
      <select className="form-input mt-1 min-h-11 w-full px-3" value={source} onChange={(event) => { setSource(event.target.value); setInstalled(false); }}><option value="">Manbani tanlang</option><option value="official">libreoffice.org / rasmiy</option><option value="mirror">free-office-download.example / noma’lum</option></select>
    </label>
    <StageButton disabled={source !== 'official'} onClick={() => { setInstalled(true); done(); }}>Tekşiriş va örnatiş bosqiçini köriş</StageButton>
    {installed && <p role="status" className="text-sm text-brand-dark">Faqat sinov oynasi: haqiqiy dastur örnatilmadi.</p>}
  </div>;
}

function TroubleshootingPractice({ done }: { done: () => void }) {
  const [checked, setChecked] = useState<string[]>([]);
  const steps = ['Monitor quvvatini tekşiriş', 'Kabel uçlarini köriş', 'Tizim bloki yoqilganini tekşiriş', 'Tasvir çiqiş manbasini tekşiriş'];
  return <div className="space-y-2">
    <p className="text-sm text-slatefine">Monitor yonadi, tasvir yöq. Xavfsiz, oddiy tekşiruvlardan boşlang.</p>
    {steps.map((step) => <label key={step} className="flex min-h-11 items-center gap-2 rounded-lg border border-hairline px-3 text-sm text-ink"><input type="checkbox" checked={checked.includes(step)} onChange={(event) => setChecked((items) => event.target.checked ? [...items, step] : items.filter((item) => item !== step))} />{step}</label>)}
    <StageButton onClick={() => { if (steps.slice(0, 3).every((step) => checked.includes(step))) done(); }}>Tekşiruvlarni bajardim</StageButton>
  </div>;
}

function AnatomyPractice({ activity, done }: { activity: ActivityData; done: () => void }) {
  const [choice, setChoice] = useState('');
  const [selectedParts, setSelectedParts] = useState<string[]>([]);
  const task = normalizeTask(activity.task);
  if (/cpu|ram|ssd|motherboard/.test(task)) {
    const components = [
      { id: 'cpu', label: 'CPU', use: 'Buyruqlarni bajaradi va hisoblaydi.' },
      { id: 'ram', label: 'RAM', use: 'Oçiq ilovalarga vaqtinça kerakli ma’lumotni saqlaydi.' },
      { id: 'ssd', label: 'SSD/HDD', use: 'Fayllarni quvvat öçganda ham uzoq saqlaydi.' },
      { id: 'board', label: 'Motherboard', use: 'Qismlarni bir-biriga ulaydi.' },
    ];
    const flow = ['Fayl SSD/HDD dan öqiladi', 'Ilova RAM da işlaydi', 'CPU buyruqlarni bajaradi', 'Natija ekranda körinadi'];
    return <div className="space-y-3"><fieldset className="grid gap-2 sm:grid-cols-2"><legend className="mb-2 text-sm font-semibold text-ink">Qismlarni tanlab, vazifasini köring.</legend>{components.map((part) => <label key={part.id} className="flex min-h-12 items-center gap-2 rounded-lg border border-hairline px-3 text-sm text-ink"><input type="checkbox" checked={selectedParts.includes(part.id)} onChange={(event) => { const next = event.target.checked ? [...selectedParts, part.id] : selectedParts.filter((id) => id !== part.id); setSelectedParts(next); if (components.every((item) => next.includes(item.id))) done(); }} /><strong>{part.label}</strong><span className="text-slatefine">{part.use}</span></label>)}</fieldset><div className="space-y-1"><p className="text-xs font-semibold text-slatefine">Hujjatni oçiş va saqlaş oqimi</p>{flow.map((item, index) => <div key={item} className="rounded-lg bg-sand px-3 py-2 text-sm text-ink">{index + 1}. {item}</div>)}</div></div>;
  }
  const parts = [
    { id: 'cpu', label: 'CPU', use: 'Buyruqlarni hisoblab bajaradi.' },
    { id: 'ram', label: 'RAM', use: 'Oçiq dasturlar işlatayotgan vaqtinçalik joy.' },
    { id: 'ssd', label: 'SSD', use: 'Fayllarni uzoq muddat saqlaydi.' },
    { id: 'monitor', label: 'Monitor', use: 'Tasvirni körsatadi.' },
  ];
  return <div className="space-y-2"><p className="text-sm font-semibold text-ink">Fayl öçirilgandan keyin ham saqlanib qolişi uçun qaysi qism kerak?</p>
    <div className="flex flex-wrap gap-2">{parts.map((part) => <StageButton key={part.id} onClick={() => setChoice(part.id)}>{part.label}</StageButton>)}</div>
    {choice && <p className="text-sm text-slatefine" aria-live="polite">{parts.find((part) => part.id === choice)?.use}</p>}
    <StageButton onClick={() => { if (choice === 'ssd') done(); }} disabled={!choice}>Tanlovni tekşiriş</StageButton>
  </div>;
}

function OrientationPractice({ activity, done, onIncomplete }: { activity: ActivityData; done: () => void; onIncomplete?: () => void }) {
  const [choice, setChoice] = useState('');
  const [classifications, setClassifications] = useState<Record<string, string>>({});
  const task = normalizeTask(activity.task);
  if (/maktabga ariza|matn muharriri/.test(task)) {
    const items = [
      { id: 'writer', label: 'Matn muharriri', role: 'vosita' },
      { id: 'file', label: 'Ariza.docx', role: 'natija' },
      { id: 'mouse', label: 'Siçqonça', role: 'vosita' },
      { id: 'monitor', label: 'Monitor', role: 'qurilma' },
    ];
    const complete = () => { if (classifications.writer === 'vosita' && classifications.file === 'natija') done(); else onIncomplete?.(); };
    return <fieldset className="space-y-2"><legend className="text-sm font-semibold text-ink">Ariza vazifasida vosita va saqlangan natijani ajrating.</legend>
      {items.map((item) => <label key={item.id} className="flex min-h-11 flex-wrap items-center gap-2 border-b border-hairline py-2 text-sm text-ink"><span className="min-w-32">{item.label}</span><select className="form-input min-h-10 px-2" value={classifications[item.id] ?? ''} onChange={(event) => { const next = { ...classifications, [item.id]: event.target.value }; setClassifications(next); if (next.writer === 'vosita' && next.file === 'natija') done(); }}><option value="">Turini tanlang</option><option value="vosita">Işlaş vositasi</option><option value="natija">Saqlangan natija</option><option value="qurilma">Jismoniy qurilma</option></select></label>)}
      <StageButton onClick={complete}>Javoblarni tekşiriş</StageButton>
    </fieldset>;
  }
  if (/noutbuk|stol kompyuter|haftada uch/.test(task)) {
    return <div className="space-y-2"><p className="text-sm font-semibold text-ink">Öquvçi haftada uç joyda onlayn darsga qatnaşadi. Qaysi qurilma mos?</p><label className="flex min-h-11 items-center gap-2 text-sm text-ink"><input type="radio" name="computer-device-fit" checked={choice === 'laptop'} onChange={() => setChoice('laptop')} />Noutbuk: batareyasi bor va köçiriş oson</label><label className="flex min-h-11 items-center gap-2 text-sm text-ink"><input type="radio" name="computer-device-fit" checked={choice === 'desktop'} onChange={() => setChoice('desktop')} />Stol kompyuteri: monitor va tizim bloki alohida, joydan joyga köçiriş qiyinroq</label><StageButton onClick={() => { if (choice === 'laptop') done(); else onIncomplete?.(); }} disabled={!choice}>Tanlov va sababni tekşiriş</StageButton></div>;
  }
  if (/klaviatura, mikrofon|monitor, printer|kirish.*chiqish|input.*output/.test(task)) {
    const items = [
      { id: 'keyboard', label: 'Klaviatura', correct: 'kirish' },
      { id: 'mic', label: 'Mikrofon', correct: 'kirish' },
      { id: 'monitor', label: 'Monitor', correct: 'chiqish' },
      { id: 'printer', label: 'Printer', correct: 'chiqish' },
      { id: 'speaker', label: 'Karnay', correct: 'chiqish' },
      { id: 'touch', label: 'Sensorli ekran', correct: 'both' },
    ];
    return <fieldset className="space-y-2"><legend className="text-sm font-semibold text-ink">Har qurilma ma’lumot kiritadimi, çiqaradimi yoki ikkalasini ham bajaradimi?</legend>{items.map((item) => <label key={item.id} className="flex min-h-11 flex-wrap items-center gap-2 border-b border-hairline py-2 text-sm text-ink"><span className="min-w-24">{item.label}</span><select className="form-input min-h-10 px-2" value={classifications[item.id] ?? ''} onChange={(event) => { const next = { ...classifications, [item.id]: event.target.value }; setClassifications(next); if (items.every((device) => next[device.id] === device.correct)) done(); }}><option value="">Turini tanlang</option><option value="kirish">Kiriş / input</option><option value="chiqish">Çiqiş / output</option><option value="both">Ikkalasi</option></select></label>)}<StageButton onClick={() => { if (items.every((item) => classifications[item.id] === item.correct)) done(); else onIncomplete?.(); }}>Guruhlarni tekşiriş</StageButton></fieldset>;
  }
  if (/windows|matn muharriri|monitor|hardware|software/.test(task)) {
    const items = [
      { id: 'keyboard', label: 'Klaviatura', correct: 'hardware' },
      { id: 'windows', label: 'Windows', correct: 'software' },
      { id: 'editor', label: 'Matn muharriri', correct: 'software' },
      { id: 'monitor', label: 'Monitor', correct: 'hardware' },
      { id: 'calc', label: 'Kalkulyator ilovasi', correct: 'software' },
    ];
    return <fieldset className="space-y-2"><legend className="text-sm font-semibold text-ink">Buyum va dasturlarni tasniflang.</legend>{items.map((item) => <label key={item.id} className="flex min-h-11 flex-wrap items-center gap-2 border-b border-hairline py-2 text-sm text-ink"><span className="min-w-32">{item.label}</span><select className="form-input min-h-10 px-2" value={classifications[item.id] ?? ''} onChange={(event) => { const next = { ...classifications, [item.id]: event.target.value }; setClassifications(next); if (items.every((device) => next[device.id] === device.correct)) done(); }}><option value="">Turini tanlang</option><option value="hardware">Hardware / qurilma</option><option value="software">Software / dastur</option></select></label>)}<StageButton onClick={() => { if (items.every((item) => classifications[item.id] === item.correct)) done(); else onIncomplete?.(); }}>Javoblarni tekşiriş</StageButton></fieldset>;
  }
  if (/monitor yon|kompyuterni yoqing|yoqing.*o‘chiring|suyuqlikni/.test(task)) {
    const steps = [
      { id: 'safe', label: 'Suyuqlikni çetga olib, sim yölini xavfsiz qiling.', correct: true },
      { id: 'power', label: 'Quvvat tugmasini bir marta bosib, yuklanişini kuting.', correct: true },
      { id: 'save', label: 'Iş tugagaç, hujjatni saqlang va Start > Power > Shut down ni tanlang.', correct: true },
      { id: 'cable', label: 'Windows oçiq paytda elektr simini uzib qöying.', correct: false },
    ];
    return <fieldset className="space-y-2"><legend className="text-sm font-semibold text-ink">Xavfsiz iş ketma-ketligi uçun töğri amallarni tanlang.</legend>{steps.map((step) => <label key={step.id} className="flex min-h-11 items-start gap-2 rounded-lg border border-hairline p-2 text-sm text-ink"><input className="mt-1 size-4" type="checkbox" checked={classifications[step.id] === 'yes'} onChange={(event) => setClassifications((current) => ({ ...current, [step.id]: event.target.checked ? 'yes' : 'no' }))} />{step.label}</label>)}<StageButton onClick={() => { if (steps.filter((step) => step.correct).every((step) => classifications[step.id] === 'yes') && classifications.cable !== 'yes') done(); else onIncomplete?.(); }}>Ketma-ketlikni tekşiring</StageButton></fieldset>;
  }
  const steps = [
    { id: 'correct', label: 'Dastur oçiş → matn yoziş → faylni saqlaş', correct: true },
    { id: 'save-first', label: 'Faylni saqlaş → kompyuterni öçiriş → matn yoziş', correct: false },
    { id: 'device', label: 'Monitor → internet → printer: bularning barçasi dastur', correct: false },
  ];
  return <div className="space-y-2"><p className="text-sm font-semibold text-ink">Hujjat tayyorlaş uçun töğri iş tartibini tanlang.</p>
    {steps.map((step) => <label key={step.id} className="flex min-h-11 items-center gap-2 rounded-lg border border-hairline px-3 text-sm text-ink"><input type="radio" name="computer-orientation-order" checked={choice === step.id} onChange={() => setChoice(step.id)} />{step.label}</label>)}
    <StageButton onClick={() => { if (steps.find((step) => step.id === choice)?.correct) done(); else onIncomplete?.(); }} disabled={!choice}>Tartibni tekşiriş</StageButton>
  </div>;
}

function CapstonePractice({ done }: { done: () => void }) {
  const [complete, setComplete] = useState<number[]>([]);
  const [folderName, setFolderName] = useState('Tadbir_Kitobxonlik');
  const [documentName, setDocumentName] = useState('Tadbir e’loni');
  const [documentBody, setDocumentBody] = useState('Kitobxonlik kuniga xuş kelibsiz! Sana va joyni kiriting.');
  const [formatted, setFormatted] = useState(false);
  const [expenses, setExpenses] = useState(['12000', '8000', '5000', '4000', '6000']);
  const [formula, setFormula] = useState('=SUM(B2:B6)');
  const [sum, setSum] = useState<number | null>(null);
  const [slides, setSlides] = useState(['Maqsad', 'Reja', 'Tadbir vaqti', 'Vazifalar', 'Xulosa']);
  const [pdf, setPdf] = useState(false);
  const [organized, setOrganized] = useState(false);
  const [recipient, setRecipient] = useState('ustoz@example.edu');
  const [permission, setPermission] = useState('viewer');
  const [shareRestricted, setShareRestricted] = useState(true);
  const [phishingClues, setPhishingClues] = useState<string[]>([]);
  const tasks = ['Virtual papka yaratiş', 'Hujjatni saqlaş', 'Hujjatni formatlaş', 'Jadval yaratiş', 'Jami summani hisoblaş', 'Taqdimot yaratiş', 'PDF nusxa çiqariş', 'Fayllarni papkaga köçiriş', 'Köruvçi ruxsatini tanlaş', 'Şubhali xabarni aniqlaş'];
  const completeStage = (index: number) => setComplete((current) => {
    if (current.includes(index)) return current;
    const next = [...current, index];
    if (next.length === tasks.length) done();
    return next;
  });
  const expenseTotal = expenses.reduce((total, value) => total + (Number(value) || 0), 0);
  const phishingItems = [
    { id: 'urgency', label: 'Xabar hisob yopilişini zudlik bilan tahdid qiladi.' },
    { id: 'domain', label: 'Havola taniş rasmiy domenga emas, example domeniga boradi.' },
    { id: 'password', label: 'Xabar sayt orqali parol kiritişni talab qiladi.' },
  ];
  const controls = [
    <div key="folder" className="space-y-2"><label className="block text-xs font-semibold text-ink">Loyiha papkasi nomi<input className="form-input mt-1 min-h-11 w-full px-3" value={folderName} onChange={(event) => setFolderName(event.target.value)} /></label><StageButton onClick={() => { if (folderName.trim() === 'Tadbir_Kitobxonlik') completeStage(0); }}>Virtual papkani yaratiş</StageButton></div>,
    <div key="document" className="space-y-2"><label className="block text-xs font-semibold text-ink">Hujjat nomi<input className="form-input mt-1 min-h-11 w-full px-3" value={documentName} onChange={(event) => setDocumentName(event.target.value)} /></label><label className="block text-xs font-semibold text-ink">E’lon matni<textarea className="form-input mt-1 min-h-20 w-full px-3 py-2" value={documentBody} onChange={(event) => setDocumentBody(event.target.value)} /></label><StageButton onClick={() => { if (documentName.trim() && documentBody.trim().length >= 20) completeStage(1); }}>Hujjatni saqlaş</StageButton></div>,
    <div key="format" className="space-y-2"><div className="rounded-lg bg-paper p-3" aria-label="Hujjat körinişi">{formatted ? <strong>{documentName}</strong> : documentName}<p className="text-xs text-slatefine">{documentBody}</p></div><StageButton disabled={!complete.includes(1)} onClick={() => { setFormatted(true); completeStage(2); }}>Sarlavhani qalin qiling va saqlang</StageButton></div>,
    <div key="sheet" className="space-y-2"><p className="text-sm text-slatefine">Xayoliy xarajatlarni kiriting (söm).</p>{expenses.map((value, index) => <label key={index} className="flex items-center gap-2 text-xs font-semibold text-ink">Xarajat {index + 1}<input className="form-input min-h-10 w-32 px-2" inputMode="numeric" value={value} onChange={(event) => setExpenses((current) => current.map((item, i) => i === index ? event.target.value.replace(/\D/g, '') : item))} /></label>)}<StageButton onClick={() => { if (expenses.every((value) => Number(value) > 0)) completeStage(3); }}>Jadvalni saqlaş</StageButton></div>,
    <div key="sum" className="space-y-2"><label className="block text-xs font-semibold text-ink">Jami formulasi<input className="form-input mt-1 min-h-10 w-full px-2 font-mono" value={formula} onChange={(event) => setFormula(event.target.value)} /></label><StageButton disabled={!complete.includes(3)} onClick={() => { if (/^=SUM\([A-Z]+\d+:[A-Z]+\d+\)$/i.test(formula)) { setSum(expenseTotal); completeStage(4); } }}>Hisoblang</StageButton>{sum !== null && <p className="text-sm font-semibold text-brand-dark" aria-live="polite">Jami: {sum.toLocaleString('uz-UZ')} söm</p>}</div>,
    <div key="slides" className="space-y-2"><p className="text-xs text-slatefine">Beş slaydga bittadan asosiy fikr yozing.</p>{slides.map((value, index) => <label key={index} className="block text-xs font-semibold text-ink">Slayd {index + 1}<input className="form-input mt-1 min-h-10 w-full px-2" value={value} onChange={(event) => setSlides((current) => current.map((item, i) => i === index ? event.target.value : item))} /></label>)}<StageButton onClick={() => { if (slides.every((slide) => slide.trim())) completeStage(5); }}>Taqdimotni saqlaş</StageButton></div>,
    <div key="pdf" className="space-y-2"><p className="text-sm text-slatefine">Fayl: {documentName || 'Hujjat'}.docx / saqlangan: {complete.includes(1) ? 'ha' : 'yöq'}</p><StageButton disabled={!complete.includes(1)} onClick={() => { setPdf(true); completeStage(6); }}>PDF ga eksport qiliş va faylni qayta oçiş</StageButton>{pdf && <p role="status" className="text-xs text-brand-dark">{documentName}.pdf virtual hujjatida sahifa tekşirildi.</p>}</div>,
    <div key="organize" className="space-y-2"><p className="text-xs text-slatefine">Tayyor fayllarni mos papkaga tartiblang.</p><ol className="list-inside list-disc text-sm text-ink"><li>{folderName}/Hujjatlar/{documentName}.docx</li><li>{folderName}/Jadval/Xarajatlar.xlsx</li><li>{folderName}/Taqdimot/Taqdimot.pptx</li><li>{folderName}/PDF/{documentName}.pdf</li></ol><StageButton disabled={!complete.includes(0) || !complete.includes(1) || !complete.includes(3) || !complete.includes(5) || !complete.includes(6)} onClick={() => { setOrganized(true); completeStage(7); }}>Fayllarni papkalarga joylaş</StageButton>{organized && <p role="status" className="text-xs text-brand-dark">Virtual fayl tuzilmasi yaratildi.</p>}</div>,
    <div key="share" className="space-y-2"><label className="block text-xs font-semibold text-ink">Qabul qiluvçi<input className="form-input mt-1 min-h-10 w-full px-2" value={recipient} onChange={(event) => setRecipient(event.target.value)} /></label><label className="block text-xs font-semibold text-ink">Ruxsat<select className="form-input mt-1 min-h-10 w-full px-2" value={permission} onChange={(event) => setPermission(event.target.value)}><option value="viewer">Viewer / Читатель</option><option value="commenter">Commenter / Комментатор</option><option value="editor">Editor / Редактор</option></select></label><label className="flex min-h-10 items-center gap-2 text-sm text-ink"><input type="checkbox" checked={shareRestricted} onChange={(event) => setShareRestricted(event.target.checked)} />Faqat körsatilgan odamga ruxsat</label><StageButton disabled={!complete.includes(7)} onClick={() => { if (recipient.includes('@') && shareRestricted && permission === 'viewer') completeStage(8); }}>Ruxsatni tekşirib ulaşiş</StageButton></div>,
    <div key="phishing" className="space-y-2"><p className="rounded-lg bg-sand p-3 text-sm text-ink">“Akkauntingiz yopiladi. Hozir example.com manzilida parolingizni kiriting.”</p><fieldset className="space-y-1"><legend className="text-xs font-semibold text-ink">Şubhali belgilarni tanlang</legend>{phishingItems.map((item) => <label key={item.id} className="flex min-h-9 items-center gap-2 text-xs text-ink"><input type="checkbox" checked={phishingClues.includes(item.id)} onChange={(event) => setPhishingClues((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))} />{item.label}</label>)}</fieldset><StageButton disabled={!complete.includes(8)} onClick={() => { if (phishingClues.length === phishingItems.length) completeStage(9); }}>Belgilangan xavflarni tekşiriş</StageButton></div>,
  ];
  return <div className="space-y-2">
    <p className="text-sm text-slatefine">Bosqiçlar ketma-ket bajariladi. Har tugma tegişli amalni virtual iş muhitida bajaradi.</p>
    <ol className="space-y-2">{tasks.map((task, index) => <li key={task} className="space-y-2 rounded-lg border border-hairline p-3"><div className="flex items-center gap-2"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-sand text-xs font-bold text-brand">{complete.includes(index) ? <Check aria-hidden="true" className="size-4" /> : index + 1}</span><span className="text-sm font-semibold text-ink">{task}</span></div>{!complete.includes(index) && (index === 0 || complete.includes(index - 1)) && <div className="ps-9">{controls[index]}</div>}</li>)}</ol>
    {complete.includes(7) && <p className="rounded-lg bg-canvas p-3 text-xs text-slatefine">Vazifa/{documentName || 'Vazifa'}.docx / Xarajatlar.xlsx / Taqdimot.pptx / {documentName || 'Vazifa'}.pdf</p>}
    <p className="text-xs text-slatefine" aria-live="polite">Yakunlandi: {complete.length}/{tasks.length}. Bu loyiha faqat virtual fayllar bilan işlaydi.</p>
  </div>;
}

export function ComputerLiteracyActivity({ activity, lessonId, onComplete, onReset }: Props) {
  const [resetKey, setResetKey] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [checked, setChecked] = useState(false);
  const [reset, setReset] = useState(false);
  const complete = () => { setCompleted((wasComplete) => { if (!wasComplete) onComplete(); return true; }); };
  const decisions = taskDecisionsFor(lessonId);
  const filesComplete = (action: string) => {
    const task = normalizeTask(activity.task);
    const expected = /zip|arxiv/.test(task) ? 'zip' : /tikla|qayta tik|restore/.test(task) ? 'restore' : /o‘chir|o'chir|delete|savat/.test(task) ? 'delete' : /nomini|nom ber|rename/.test(task) ? 'rename' : /nusxa|copy/.test(task) ? 'copy' : /papka yar|folder yarat|yangi papka/.test(task) ? 'create' : 'move';
    if (action === expected) complete();
  };
  const content = (() => {
    switch (activity.kind) {
      case 'mouse': return <MousePractice done={complete} />;
      case 'keyboard': return <KeyboardPractice activity={activity} done={complete} />;
      case 'files': return <FilePractice activity={activity} done={filesComplete} />;
      case 'spreadsheet': return <SpreadsheetPractice lessonId={lessonId} done={complete} />;
      case 'phishing': return <PhishingPractice done={complete} />;
      case 'security': return decisions ? <TaskDecisionPractice {...decisions} done={complete} /> : <SecurityPractice done={complete} />;
      case 'email': return decisions ? <TaskDecisionPractice {...decisions} done={complete} /> : <EmailPractice lessonId={lessonId} done={complete} />;
      case 'sharing': return <SharingPractice activity={activity} done={complete} />;
      case 'document': return <DocumentPractice lessonId={lessonId} done={complete} />;
      case 'slides': return <SlidesPractice done={complete} />;
      case 'search': return <SearchPractice done={complete} />;
      case 'browser': return <BrowserPractice activity={activity} done={complete} />;
      case 'windows': return <WindowPractice activity={activity} done={complete} />;
      case 'apps': return decisions ? <TaskDecisionPractice {...decisions} done={complete} /> : <AppPractice done={complete} />;
      case 'troubleshooting': return decisions ? <TaskDecisionPractice {...decisions} done={complete} /> : <TroubleshootingPractice done={complete} />;
      case 'capstone': return <CapstonePractice done={complete} />;
      case 'anatomy': return <AnatomyPractice activity={activity} done={complete} />;
      case 'orientation': return <OrientationPractice activity={activity} done={complete} onIncomplete={() => setChecked(true)} />;
      default: return <p className="text-sm text-slatefine">Uşbu maşq turi hozirça qöllanmaydi.</p>;
    }
  })();
  const hasInternalCheckButton = Boolean(
    decisions || !['mouse', 'keyboard', 'files', 'search'].includes(activity.kind),
  );

  return <section className="space-y-3 rounded-2xl border border-hairline bg-canvas p-4 sm:p-5" aria-labelledby={`computer-activity-${lessonId}`}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="space-y-1"><h3 id={`computer-activity-${lessonId}`} className="text-base font-bold text-ink">Amaliy simulyatsiya</h3><p className="text-sm font-medium text-brand-dark">{activity.goal}</p></div>
      <span role="status" aria-live="polite" className="inline-flex items-center gap-1 text-xs font-semibold text-slatefine">{completed && <Check aria-hidden="true" className="size-4 text-mint" />}{completed ? 'Maşq bajarildi' : 'Maşq davom etmoqda'}</span>
    </div>
    <div className="text-sm text-slatefine">{activity.instructions.map((instruction, index) => <p key={index}>{index + 1}. {instruction}</p>)}</div>
    <p className="rounded-lg bg-paper px-3 py-2 text-sm text-ink">Topşiriq: {activity.task}</p>
    <div key={`${lessonId}-${resetKey}`} className="space-y-3">{content}</div>
    <div className="flex flex-wrap gap-2">
      {!hasInternalCheckButton && !completed && (
        <StageButton onClick={() => setChecked(true)}>Natijani tekşiriş</StageButton>
      )}
      <StageButton onClick={() => { setCompleted(false); setChecked(false); setReset(true); setResetKey((value) => value + 1); onReset(); }}>
        <span className="inline-flex items-center gap-2"><RotateCcw aria-hidden="true" className="size-4" />Qayta boşlaş</span>
      </StageButton>
    </div>
    <p role="status" aria-live="polite" className="text-sm text-slatefine">
      {completed ? activity.successCriteria : checked ? activity.errorFeedback : reset ? activity.resetBehavior : 'Bajarilgaç natijani tekşiring; xato bölsa izohni öqib qayta urinib köring.'}
    </p>
    <p className="text-xs text-slatefine">Uşbu simulyatsiyada haqiqiy fayllar, parollar yoki internet aloqasi işlatilmaydi.</p>
  </section>;
}
