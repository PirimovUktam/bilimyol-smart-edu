// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ComputerActivity, ComputerVisual } from '@/domain/entities/Lesson';
import { ComputerLiteracyActivity } from '@/features/lesson/ComputerLiteracyActivity';
import { ComputerLiteracyVisual } from '@/features/lesson/ComputerLiteracyVisual';

afterEach(() => cleanup());

const makeActivity = (kind: ComputerActivity['kind'], task = 'Sinov vazifasi.'): ComputerActivity => ({
  kind,
  goal: 'Amaliy ko‘nikmani mashq qiling.',
  instructions: ['Ko‘rsatmani o‘qing.', 'Amalni bajaring.'],
  task,
  successCriteria: 'Vazifa muvaffaqiyatli bajarildi.',
  errorFeedback: 'Barcha shartlarni bajaring.',
  resetBehavior: 'Holat boshidan tiklandi.',
});

describe('ComputerLiteracyActivity — interactive simulation suites', () => {
  it('completes spreadsheet 08_04, 08_05 (SUM + AVERAGE), 08_06 (sort/filter/chart), and fallback message', () => {
    const onComplete4 = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('spreadsheet')}
        lessonId="lesson_computer_08_04"
        onComplete={onComplete4}
        onReset={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText('Bozor summasi'), { target: { value: '15000abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Uch xarajat qatorini tekshirish' }));
    expect(onComplete4).toHaveBeenCalledTimes(1);
    cleanup();

    const onComplete5 = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('spreadsheet')}
        lessonId="lesson_computer_08_05"
        onComplete={onComplete5}
        onReset={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText(/Jami formulasi/), { target: { value: '=BAD()' } });
    fireEvent.click(screen.getByRole('button', { name: 'SUM ni hisoblash' }));
    expect(onComplete5).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Jami formulasi/), { target: { value: '=SUM(B2:B6)' } });
    fireEvent.click(screen.getByRole('button', { name: 'SUM ni hisoblash' }));
    fireEvent.change(screen.getByLabelText(/O‘rtacha formulasi/), { target: { value: '=СРЗНАЧ(B2:B6)' } });
    fireEvent.click(screen.getByRole('button', { name: 'AVERAGE ni hisoblash' }));
    expect(onComplete5).toHaveBeenCalledTimes(1);
    cleanup();

    const onComplete6 = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('spreadsheet')}
        lessonId="lesson_computer_08_06"
        onComplete={onComplete6}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Bozor: 12/ }));
    fireEvent.change(screen.getByLabelText(/Kategoriyani filtrlang/), { target: { value: 'Bozor' } });
    fireEvent.change(screen.getByLabelText(/Diagrammaga sarlavha bering/), { target: { value: 'May xarajatlari' } });
    expect(screen.getByRole('img', { name: /May xarajatlari: Bozor jami 18000/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Saralash, filtr va diagrammani tekshirish' }));
    expect(onComplete6).toHaveBeenCalledTimes(1);
    cleanup();

    render(
      <ComputerLiteracyActivity
        activity={makeActivity('spreadsheet')}
        lessonId="lesson_computer_unknown"
        onComplete={vi.fn()}
        onReset={vi.fn()}
      />,
    );
    expect(screen.getByText(/topshiriq topilmadi/)).toBeTruthy();
  });

  it('completes phishing, security, email (default & extension request), and sharing (single & group)', () => {
    const onPhish = vi.fn();
    const onReset = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('phishing')}
        lessonId="lesson_phish"
        onComplete={onPhish}
        onReset={onReset}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Natijani tekshirish' }));
    expect(screen.getByText('Barcha shartlarni bajaring.')).toBeTruthy();
    for (const cb of screen.getAllByRole('checkbox')) {
      fireEvent.click(cb);
    }
    fireEvent.click(screen.getByRole('button', { name: /Belgilarni tekshirish \(3\/3\)/ }));
    expect(onPhish).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /Qayta boshlash/ }));
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Holat boshidan tiklandi.')).toBeTruthy();
    cleanup();

    const onSec = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('security')}
        lessonId="lesson_sec_custom"
        onComplete={onSec}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByLabelText(/Tonggi yomg‘ir/));
    fireEvent.click(screen.getByRole('button', { name: 'Tanlovni baholash' }));
    expect(onSec).toHaveBeenCalledTimes(1);
    cleanup();

    const onEmail = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('email')}
        lessonId="lesson_computer_07_02"
        onComplete={onEmail}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'So‘rov xatini tekshirish' }));
    expect(onEmail).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Xabar/), {
      target: { value: 'Assalomu alaykum, loyihani 15.12.2026 sanasida topshirsam maylimi?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'So‘rov xatini tekshirish' }));
    expect(onEmail).toHaveBeenCalledTimes(1);
    cleanup();

    const onShareGroup = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('sharing', 'Uch guruhdosh tahrirlasin, ustoz izoh bersin.')}
        lessonId="lesson_share_group"
        onComplete={onShareGroup}
        onReset={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText('Guruhdosh 1'), { target: { value: 'editor' } });
    fireEvent.change(screen.getByLabelText('Guruhdosh 2'), { target: { value: 'editor' } });
    fireEvent.change(screen.getByLabelText('Guruhdosh 3'), { target: { value: 'editor' } });
    fireEvent.change(screen.getByLabelText('Ustoz'), { target: { value: 'commenter' } });
    fireEvent.change(screen.getByLabelText('Qolgan internet foydalanuvchilari'), { target: { value: 'restricted' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ruxsatlarni tekshirish' }));
    expect(onShareGroup).toHaveBeenCalledTimes(1);
    cleanup();

    const onShareSingle = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('sharing', 'Hisobotni ustoz bilan ulashing.')}
        lessonId="lesson_share_single"
        onComplete={onShareSingle}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ruxsat bilan ulashish' }));
    expect(onShareSingle).toHaveBeenCalledTimes(1);
  });

  it('completes document (08_01, 08_02, 08_03), slides, search, and browser variants', () => {
    const onDoc1 = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('document')}
        lessonId="lesson_computer_08_01"
        onComplete={onDoc1}
        onReset={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText(/Sarlavha/), { target: { value: 'Bahorgi sayohatga tayyorgarlik' } });
    fireEvent.change(screen.getByLabelText(/Matn/), {
      target: { value: 'Sayohat uchun zarur buyumlar va marshrut rejasi.' },
    });
    fireEvent.change(screen.getByLabelText(/Saqlash formati/), { target: { value: 'DOCX' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hujjatni tekshirish va saqlash' }));
    expect(onDoc1).toHaveBeenCalledTimes(1);
    cleanup();

    const onDoc2 = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('document')}
        lessonId="lesson_computer_08_02"
        onComplete={onDoc2}
        onReset={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText(/Sarlavha/), { target: { value: 'Mahalla kitobxonlik kuni' } });
    fireEvent.change(screen.getByLabelText(/Birinchi qisqa bo‘lim/), { target: { value: 'Shanba, kutubxona' } });
    fireEvent.change(screen.getByLabelText(/Ikkinchi qisqa bo‘lim/), { target: { value: 'Suhbat va viktorina' } });
    fireEvent.change(screen.getByLabelText(/Qator 1/), { target: { value: '10:00 Ochilish' } });
    fireEvent.change(screen.getByLabelText(/Qator 2/), { target: { value: '11:00 Mutolaa' } });
    fireEvent.change(screen.getByLabelText(/Qator 3/), { target: { value: '12:00 Yakun' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hujjatni tekshirish va saqlash' }));
    expect(onDoc2).toHaveBeenCalledTimes(1);
    cleanup();

    const onDoc3 = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('document')}
        lessonId="lesson_computer_08_03"
        onComplete={onDoc3}
        onReset={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText(/Sarlavha/), { target: { value: 'Kutubxonaga a’zo bo‘lish arizasi' } });
    fireEvent.change(screen.getByLabelText(/Matn/), {
      target: { value: 'Men Aziza Karimova, maktab kutubxonasiga a’zo bo‘lishni so‘rayman.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Oldindan ko‘rish / Print preview' }));
    fireEvent.click(screen.getByRole('button', { name: 'PDF ga eksport qilish' }));
    expect(onDoc3).toHaveBeenCalledTimes(1);
    cleanup();

    const onSlides = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('slides')}
        lessonId="lesson_slides"
        onComplete={onSlides}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Besh slaydli rejani saqlash' }));
    expect(onSlides).toHaveBeenCalledTimes(1);
    cleanup();

    const onSearch = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('search')}
        lessonId="lesson_search"
        onComplete={onSearch}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Qidirish (namuna)' }));
    fireEvent.click(screen.getByRole('button', { name: /support\.microsoft\.com/ }));
    expect(onSearch).toHaveBeenCalledTimes(1);
    cleanup();

    const onTabs = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('browser', 'Maktab saytini bir tabda ochib lug‘atga o‘ting.')}
        lessonId="lesson_browser_tabs"
        onComplete={onTabs}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Maktab saytini birinchi tabda ochish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lug‘atni yangi tabda ochish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lug‘at' }));
    fireEvent.click(screen.getByRole('button', { name: 'Maktab sayti' }));
    fireEvent.click(screen.getByRole('button', { name: 'Umumiy kompyuterda hisobdan chiqish' }));
    expect(onTabs).toHaveBeenCalledTimes(1);
    cleanup();

    const onBank = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('browser', 'mybank.uz va soxta manzilni taqqoslang.')}
        lessonId="lesson_browser_bank"
        onComplete={onBank}
        onReset={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText('Rasmiyligi tasdiqlanmagan manzil'), {
      target: { value: 'mybank-login-help.example' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Bank manzilini rasmiy manbadan mustaqil tekshirish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tekshiruvni yakunlash' }));
    expect(onBank).toHaveBeenCalledTimes(1);
    cleanup();

    const onPdf = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('browser', 'PDF topshiriq faylini yuklab javobni yuboring.')}
        lessonId="lesson_browser_pdf"
        onComplete={onPdf}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /topshiriq\.pdf/ }));
    fireEvent.change(screen.getByLabelText(/Yuklanadigan javob fayli/), { target: { value: 'Javob.docx' } });
    fireEvent.change(screen.getByLabelText('Qabul qiluvchi joy'), { target: { value: 'course' } });
    fireEvent.click(screen.getByRole('button', { name: 'Javobni kurs portaliga yuklash' }));
    expect(onPdf).toHaveBeenCalledTimes(1);
    cleanup();

    const onUrl = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('browser', 'Rasmiy yordam sahifasini oching.')}
        lessonId="lesson_browser_url"
        onComplete={onUrl}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Manzilni tekshirish va ochish' }));
    expect(onUrl).toHaveBeenCalledTimes(1);
  });

  it('completes windows, apps, troubleshooting, anatomy, orientation, and capstone simulations', () => {
    const onWinPower = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('windows', 'Tanaffusga chiqqanda lock yoki sign out tanlang.')}
        lessonId="lesson_win_power"
        onComplete={onWinPower}
        onReset={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText(/Bir necha daqiqaga/), { target: { value: 'Lock' } });
    fireEvent.change(screen.getByLabelText(/Umumiy kompyuterni/), { target: { value: 'Sign out' } });
    fireEvent.change(screen.getByLabelText(/Kunlik ish tugadi/), { target: { value: 'Shut down' } });
    fireEvent.change(screen.getByLabelText(/Windows yangilangach/), { target: { value: 'Restart' } });
    expect(onWinPower).toHaveBeenCalledTimes(1);
    cleanup();

    const onWinSound = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('windows', 'Sound sozlamasini qidiring.')}
        lessonId="lesson_win_sound"
        onComplete={onWinSound}
        onReset={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText(/Sozlama qidiruvi/), { target: { value: 'Sound' } });
    fireEvent.click(screen.getByRole('button', { name: /Ovoz bo‘limini ochish/ }));
    expect(onWinSound).toHaveBeenCalledTimes(1);
    cleanup();

    const onWinTaskbar = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('windows', 'Start menyusi va taskbarni toping.')}
        lessonId="lesson_win_taskbar"
        onComplete={onWinTaskbar}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start / Пуск' }));
    fireEvent.click(screen.getByRole('button', { name: 'Taskbarni topdim' }));
    expect(onWinTaskbar).toHaveBeenCalledTimes(1);
    cleanup();

    const onWinScale = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('windows', 'Display scale yoki magnifier tanlang.')}
        lessonId="lesson_win_scale"
        onComplete={onWinScale}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByLabelText(/Scale\/Масштаб/));
    fireEvent.click(screen.getByRole('button', { name: 'Mos variantni tanlash' }));
    expect(onWinScale).toHaveBeenCalledTimes(1);
    cleanup();

    const onWinDefault = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('windows', 'Oynalarni yonma-yon joylang.')}
        lessonId="lesson_win_snap"
        onComplete={onWinDefault}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Chapga joylash' }));
    expect(onWinDefault).toHaveBeenCalledTimes(1);
    cleanup();

    const onApp = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('apps')}
        lessonId="lesson_app_custom"
        onComplete={onApp}
        onReset={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText(/Manba/), { target: { value: 'official' } });
    fireEvent.click(screen.getByRole('button', { name: /Tekshirish va o‘rnatish/ }));
    expect(onApp).toHaveBeenCalledTimes(1);
    cleanup();

    const onTroubleshoot = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('troubleshooting')}
        lessonId="lesson_ts_custom"
        onComplete={onTroubleshoot}
        onReset={vi.fn()}
      />,
    );
    for (const cb of screen.getAllByRole('checkbox')) {
      fireEvent.click(cb);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Tekshiruvlarni bajardim' }));
    expect(onTroubleshoot).toHaveBeenCalledTimes(1);
    cleanup();

    const onAnatFlow = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('anatomy', 'CPU, RAM va SSD vazifasini belgilang.')}
        lessonId="lesson_anat_flow"
        onComplete={onAnatFlow}
        onReset={vi.fn()}
      />,
    );
    for (const cb of screen.getAllByRole('checkbox')) {
      fireEvent.click(cb);
    }
    expect(onAnatFlow).toHaveBeenCalledTimes(1);
    cleanup();

    const onAnatSingle = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('anatomy', 'Fayl saqlanadigan qismni toping.')}
        lessonId="lesson_anat_single"
        onComplete={onAnatSingle}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'SSD' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tanlovni tekshirish' }));
    expect(onAnatSingle).toHaveBeenCalledTimes(1);
    cleanup();

    const onOrient = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('orientation', 'Hujjat tayyorlash tartibini tanlang.')}
        lessonId="lesson_orient_default"
        onComplete={onOrient}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByLabelText(/Dastur ochish/));
    fireEvent.click(screen.getByRole('button', { name: 'Tartibni tekshirish' }));
    expect(onOrient).toHaveBeenCalledTimes(1);
    cleanup();

    const onCapstone = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('capstone')}
        lessonId="lesson_computer_10_04"
        onComplete={onCapstone}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Virtual papkani yaratish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hujjatni saqlash' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sarlavhani qalin qiling va saqlang' }));
    fireEvent.click(screen.getByRole('button', { name: 'Jadvalni saqlash' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hisoblang' }));
    fireEvent.click(screen.getByRole('button', { name: 'Taqdimotni saqlash' }));
    fireEvent.click(screen.getByRole('button', { name: 'PDF ga eksport qilish va faylni qayta ochish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fayllarni papkalarga joylash' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ruxsatni tekshirib ulashish' }));
    for (const cb of screen.getAllByRole('checkbox')) {
      fireEvent.click(cb);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Belgilangan xavflarni tekshirish' }));
    expect(onCapstone).toHaveBeenCalledTimes(1);
  });

  it('renders orientation classification variants and all seven ComputerLiteracyVisual kinds', () => {
    const onLaptop = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('orientation', 'Noutbuk yoki stol kompyuter tanlang.')}
        lessonId="lesson_orient_laptop"
        onComplete={onLaptop}
        onReset={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByLabelText(/Noutbuk:/));
    fireEvent.click(screen.getByRole('button', { name: 'Tanlov va sababni tekshirish' }));
    expect(onLaptop).toHaveBeenCalledTimes(1);
    cleanup();

    const onSafe = vi.fn();
    render(
      <ComputerLiteracyActivity
        activity={makeActivity('orientation', 'Kompyuterni yoqing va xavfsiz o‘chiring.')}
        lessonId="lesson_orient_safe"
        onComplete={onSafe}
        onReset={vi.fn()}
      />,
    );
    const boxes = screen.getAllByRole('checkbox');
    fireEvent.click(boxes[0]);
    fireEvent.click(boxes[1]);
    fireEvent.click(boxes[2]);
    fireEvent.click(screen.getByRole('button', { name: 'Ketma-ketlikni tekshiring' }));
    expect(onSafe).toHaveBeenCalledTimes(1);
    cleanup();

    const kinds: ComputerVisual['kind'][] = [
      'flow',
      'hierarchy',
      'keyboard',
      'anatomy',
      'comparison',
      'spreadsheet',
      'diagram',
    ];
    for (const kind of kinds) {
      render(
        <ComputerLiteracyVisual
          lessonId="lesson_computer_test"
          visual={{
            kind,
            title: `Vizual ${kind}`,
            labels: ['CPU', 'RAM', 'SSD'],
            caption: `Izoh ${kind}`,
            altText: `Alt ${kind}`,
            assetSource: '',
          }}
        />,
      );
      expect(screen.getByRole('figure', { name: `Alt ${kind}` })).toBeTruthy();
      if (kind === 'keyboard' || kind === 'anatomy' || kind === 'diagram') {
        const ramBtn = screen.getByRole('button', { name: /RAM/ });
        fireEvent.click(ramBtn);
        expect(ramBtn.getAttribute('aria-pressed')).toBe('true');
      }
      cleanup();
    }
  });
});
