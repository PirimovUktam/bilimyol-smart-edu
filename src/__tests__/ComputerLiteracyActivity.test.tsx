import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComputerActivity } from '@/domain/entities/Lesson';

const hookState: { slots: unknown[]; index: number } = { slots: [], index: 0 };

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useState: <T,>(initial: T | (() => T)): [T, React.Dispatch<React.SetStateAction<T>>] => {
      const slot = hookState.index++;
      if (!(slot in hookState.slots)) {
        hookState.slots[slot] = typeof initial === 'function' ? (initial as () => T)() : initial;
      }
      const setState: React.Dispatch<React.SetStateAction<T>> = (next) => {
        hookState.slots[slot] = typeof next === 'function'
          ? (next as (previous: T) => T)(hookState.slots[slot] as T)
          : next;
      };
      return [hookState.slots[slot] as T, setState];
    },
    useRef: <T,>(initial: T) => {
      const slot = hookState.index++;
      if (!(slot in hookState.slots)) hookState.slots[slot] = { current: initial };
      return hookState.slots[slot] as React.MutableRefObject<T>;
    },
  };
});

import { ComputerLiteracyActivity } from '@/features/lesson/ComputerLiteracyActivity';

function render(activity: ComputerActivity, onComplete = vi.fn(), lessonId = 'test') {
  hookState.index = 0;
  const tree = expand(ComputerLiteracyActivity({ activity, lessonId, onComplete, onReset: vi.fn() }));
  return { tree, onComplete };
}

function expand(node: React.ReactNode): React.ReactNode {
  if (Array.isArray(node)) return node.map(expand);
  if (!React.isValidElement(node)) return node;
  if (typeof node.type === 'function') return expand((node.type as (props: unknown) => React.ReactNode)(node.props));
  const props = node.props as { children?: React.ReactNode };
  return props.children === undefined ? node : React.cloneElement(node, {}, expand(props.children));
}

type AnyElement = React.ReactElement<Record<string, unknown>>;

function findElement(tree: React.ReactNode, predicate: (element: AnyElement) => boolean): AnyElement {
  if (Array.isArray(tree)) {
    for (const child of tree) {
      try { return findElement(child, predicate); } catch { /* keep searching */ }
    }
  } else if (React.isValidElement<Record<string, unknown>>(tree)) {
    if (predicate(tree)) return tree;
    const children = tree.props.children as React.ReactNode;
    if (children !== undefined) return findElement(children, predicate);
  }
  throw new Error('Expected semantic control was not rendered.');
}

function textContent(node: unknown): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textContent).join(' ');
  if (React.isValidElement(node)) return textContent((node.props as { children?: React.ReactNode }).children);
  return '';
}

const activity = (kind: ComputerActivity['kind'], task = 'Sinov vazifasi.'): ComputerActivity => ({
  kind,
  goal: 'Mashq qiling.',
  instructions: ['Amalni bajaring.'],
  task,
  successCriteria: 'Vazifa bajarildi.',
  errorFeedback: 'Qayta urinib ko‘ring.',
  resetBehavior: 'Holat boshidan boshlanadi.',
});

function clickButton(tree: React.ReactNode, label: string) {
  const button = findElement(tree, (element) => element.type === 'button' && textContent(element.props.children) === label);
  (button.props.onClick as () => void)();
}

describe('ComputerLiteracyActivity mouse and keyboard practice', () => {
  beforeEach(() => { hookState.slots = []; hookState.index = 0; });

  it('moves a virtual file into the folder on drag and drop, and counts it toward completion', () => {
    const onComplete = vi.fn();
    const first = render(activity('mouse'), onComplete);
    const file = findElement(first.tree, (element) => element.type === 'button' && element.props.draggable === true);
    const folder = findElement(first.tree, (element) => element.props['aria-label'] === 'Hujjatlar papkasi');
    expect(textContent(folder.props.children)).toContain('Dars.docx faylini shu papkaga sudrab tashlang');

    (file.props.onDragStart as (event: unknown) => void)({ dataTransfer: { setData: vi.fn() } });
    const dragging = render(activity('mouse'), onComplete);
    const dropTarget = findElement(dragging.tree, (element) => element.props['aria-label'] === 'Hujjatlar papkasi');
    (dropTarget.props.onDragOver as (event: { preventDefault: () => void }) => void)({ preventDefault: vi.fn() });
    (dropTarget.props.onDrop as (event: { preventDefault: () => void }) => void)({ preventDefault: vi.fn() });

    const dropped = render(activity('mouse'), onComplete);
    const droppedFolder = findElement(dropped.tree, (element) => element.props['aria-label'] === 'Hujjatlar papkasi');
    expect(textContent(droppedFolder.props.children)).toContain('Dars.docx joylandi');
    expect(textContent(findElement(dropped.tree, (element) => element.props['aria-live'] === 'polite' && textContent(element.props.children).includes('Bajarildi:')).props.children).replace(/\s/g, '')).toContain('1/4');

    for (const name of ['Bir marta bosing', 'Ikki marta bosing', 'O‘ng tugma']) {
      const current = render(activity('mouse'), onComplete);
      const button = findElement(current.tree, (element) => element.type === 'button' && textContent(element.props.children).includes(name));
      (button.props.onClick as () => void)();
    }
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('offers virtual Ctrl and Alt keys and reflects physical modifier presses semantically', () => {
    const first = render(activity('keyboard'));
    const ctrl = findElement(first.tree, (element) => element.type === 'button' && textContent(element.props.children) === 'Ctrl');
    const alt = findElement(first.tree, (element) => element.type === 'button' && textContent(element.props.children) === 'Alt');
    expect(ctrl.props['aria-pressed']).toBe(false);
    expect(alt.props['aria-pressed']).toBe(false);
    (ctrl.props.onClick as () => void)();
    const ctrlPressed = render(activity('keyboard'));
    expect(findElement(ctrlPressed.tree, (element) => element.type === 'button' && textContent(element.props.children) === 'Ctrl').props['aria-pressed']).toBe(true);
    (findElement(ctrlPressed.tree, (element) => element.type === 'button' && textContent(element.props.children) === 'Alt').props.onClick as () => void)();

    hookState.slots = [];
    const physicalComplete = vi.fn();
    const physicalStart = render(activity('keyboard'), physicalComplete);
    const group = findElement(physicalStart.tree, (element) => element.props.role === 'group' && element.props['aria-label'] === 'Klaviatura mashqi');
    (group.props.onKeyDownCapture as (event: { key: string; repeat: boolean }) => void)({ key: 'Control', repeat: false });
    const physicalCtrl = render(activity('keyboard'), physicalComplete);
    expect(findElement(physicalCtrl.tree, (element) => element.type === 'button' && textContent(element.props.children) === 'Ctrl').props['aria-pressed']).toBe(true);
    const physicalGroup = findElement(physicalCtrl.tree, (element) => element.props.role === 'group' && element.props['aria-label'] === 'Klaviatura mashqi');
    (physicalGroup.props.onKeyUpCapture as (event: { key: string }) => void)({ key: 'Control' });
    (physicalGroup.props.onKeyDownCapture as (event: { key: string; repeat: boolean }) => void)({ key: 'Alt', repeat: false });
    const physicalAlt = render(activity('keyboard'), physicalComplete);
    expect(findElement(physicalAlt.tree, (element) => element.type === 'button' && textContent(element.props.children) === 'Alt').props['aria-pressed']).toBe(true);
    expect(textContent(findElement(physicalAlt.tree, (element) => element.props['aria-live'] === 'polite' && textContent(element.props.children).includes('/3')).props.children).replace(/\s/g, '')).toContain('2/3');
    const textInput = findElement(physicalAlt.tree, (element) => element.type === 'textarea');
    (textInput.props.onKeyDown as (event: { key: string }) => void)({ key: 'Enter' });
    expect(physicalComplete).toHaveBeenCalledTimes(1);
  });

  it('requires Space, Shift, Tab and cursor movement for the keyboard basics lesson', () => {
    const onComplete = vi.fn();
    const task = 'Bo‘sh joy qo‘shish, katta harf yozish, keyingi maydonga o‘tish va kursorni siljitish amallarini bajaring.';
    let tree = render(activity('keyboard', task), onComplete, 'lesson_computer_02_02').tree;
    clickButton(tree, 'Space');
    tree = render(activity('keyboard', task), onComplete, 'lesson_computer_02_02').tree;
    clickButton(tree, 'Shift');
    tree = render(activity('keyboard', task), onComplete, 'lesson_computer_02_02').tree;
    clickButton(tree, 'A / a');
    tree = render(activity('keyboard', task), onComplete, 'lesson_computer_02_02').tree;
    expect(onComplete).not.toHaveBeenCalled();
    clickButton(tree, 'Tab: keyingi maydon');
    tree = render(activity('keyboard', task), onComplete, 'lesson_computer_02_02').tree;
    clickButton(tree, '← kursor');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('requires saving, copying selected text, switching windows and locking for the shortcuts lesson', () => {
    const onComplete = vi.fn();
    const task = 'Matnni saqlang, nusxalang, oynani almashtiring va qurilmani qulflang.';
    let tree = render(activity('keyboard', task), onComplete, 'lesson_computer_02_03').tree;
    clickButton(tree, 'Ctrl+S: saqlash');
    tree = render(activity('keyboard', task), onComplete, 'lesson_computer_02_03').tree;
    clickButton(tree, 'Ctrl+A: tanlash');
    tree = render(activity('keyboard', task), onComplete, 'lesson_computer_02_03').tree;
    clickButton(tree, 'Ctrl+C: nusxalash');
    tree = render(activity('keyboard', task), onComplete, 'lesson_computer_02_03').tree;
    clickButton(tree, 'Alt+Tab: oynani almashtirish');
    expect(onComplete).not.toHaveBeenCalled();
    tree = render(activity('keyboard', task), onComplete, 'lesson_computer_02_03').tree;
    clickButton(tree, 'Windows+L: qulflash');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('corrects the repeated word and copies the corrected sentence into the second field', () => {
    const onComplete = vi.fn();
    const task = '“Bugun dars dars boshlandi” jumlasidagi takrorni tuzating va to‘g‘ri jumlani pastga nusxalang.';
    let tree = render(activity('keyboard', task), onComplete, 'lesson_computer_02_04').tree;
    const firstDraft = findElement(tree, (element) => element.type === 'textarea' && element.props['aria-label'] === 'Xatoli jumla');
    (firstDraft.props.onChange as (event: { target: { value: string } }) => void)({ target: { value: 'Bugun dars boshlandi' } });
    tree = render(activity('keyboard', task), onComplete, 'lesson_computer_02_04').tree;
    expect(onComplete).not.toHaveBeenCalled();
    const restoredDraft = findElement(tree, (element) => element.type === 'textarea' && element.props['aria-label'] === 'Xatoli jumla');
    (restoredDraft.props.onChange as (event: { target: { value: string } }) => void)({ target: { value: 'Bugun dars dars boshlandi' } });
    tree = render(activity('keyboard', task), onComplete, 'lesson_computer_02_04').tree;
    clickButton(tree, 'Takroriy “dars”ni belgilang');
    tree = render(activity('keyboard', task), onComplete, 'lesson_computer_02_04').tree;
    clickButton(tree, 'Delete');
    tree = render(activity('keyboard', task), onComplete, 'lesson_computer_02_04').tree;
    const corrected = findElement(tree, (element) => element.type === 'textarea' && element.props['aria-label'] === 'Xatoli jumla');
    expect(corrected.props.value).toBe('Bugun dars boshlandi');
    clickButton(tree, 'Ctrl+A: jumlani tanlash');
    tree = render(activity('keyboard', task), onComplete, 'lesson_computer_02_04').tree;
    clickButton(tree, 'Ctrl+C: nusxalash');
    tree = render(activity('keyboard', task), onComplete, 'lesson_computer_02_04').tree;
    clickButton(tree, 'Ctrl+V: pastga qo‘yish');
    const pasted = render(activity('keyboard', task), onComplete, 'lesson_computer_02_04').tree;
    expect(findElement(pasted, (element) => element.type === 'textarea' && element.props['aria-label'] === 'To‘g‘ri jumlani pastga qo‘ying').props.value).toBe('Bugun dars boshlandi');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});

describe('ComputerLiteracyActivity task-specific practice', () => {
  beforeEach(() => { hookState.slots = []; hookState.index = 0; });

  it('requires both localized five-cell SUM and AVERAGE formulas before finishing the spreadsheet task', () => {
    const onComplete = vi.fn();
    const lessonId = 'lesson_computer_08_05';
    let tree = render(activity('spreadsheet'), onComplete, lessonId).tree;
    const sumFormula = findElement(tree, (element) => element.type === 'input' && element.props.id === 'computer-sum-formula');
    (sumFormula.props.onChange as (event: { target: { value: string } }) => void)({ target: { value: '=СУММ(B2:B6)' } });
    const averageFormula = findElement(tree, (element) => element.type === 'input' && element.props.id === 'computer-average-formula');
    (averageFormula.props.onChange as (event: { target: { value: string } }) => void)({ target: { value: '=СРЗНАЧ(B2:B6)' } });

    tree = render(activity('spreadsheet'), onComplete, lessonId).tree;
    const sumButton = findElement(tree, (element) => element.type === 'button' && textContent(element.props.children) === 'SUM ni hisoblash');
    (sumButton.props.onClick as () => void)();
    tree = render(activity('spreadsheet'), onComplete, lessonId).tree;
    expect(textContent(tree).replace(/\s+/g, ' ')).toContain('Jami: 35 000 so‘m');
    expect(onComplete).not.toHaveBeenCalled();

    const averageButton = findElement(tree, (element) => element.type === 'button' && textContent(element.props.children) === 'AVERAGE ni hisoblash');
    (averageButton.props.onClick as () => void)();
    tree = render(activity('spreadsheet'), onComplete, lessonId).tree;
    expect(textContent(tree).replace(/\s+/g, ' ')).toContain('O‘rtacha: 7 000 so‘m');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('uses the activity matched to the application selection lesson', () => {
    const onComplete = vi.fn();
    const lessonId = 'lesson_computer_05_01';
    let tree = render(activity('apps'), onComplete, lessonId).tree;
    const answers = [
      ['Maktabga ariza yozish uchun qaysi turdagi ilova kerak?', 'writer'],
      ['Uy xarajatlarini hisoblash uchun qaysi ilova mos?', 'spreadsheet'],
      ['Rasmiy saytdan ma’lumot qidirish uchun qaysi ilova mos?', 'browser'],
    ];
    for (const [prompt, value] of answers) {
      const field = findElement(tree, (element) => element.type === 'select' && element.props['aria-label'] === prompt);
      (field.props.onChange as (event: { target: { value: string } }) => void)({ target: { value } });
      tree = render(activity('apps'), onComplete, lessonId).tree;
    }
    const check = findElement(tree, (element) => element.type === 'button' && textContent(element.props.children) === 'Javoblarni tekshirish');
    (check.props.onClick as () => void)();
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('keeps the shared course file restricted while assigning the requested roles', () => {
    const onComplete = vi.fn();
    const task = 'Maktab loyihasini uch guruhdoshga tahrirlash, ustozga izoh qoldirish, qolgan internet foydalanuvchilariga esa yopiq holda ulashing.';
    let tree = render(activity('sharing', task), onComplete).tree;
    const button = () => findElement(tree, (element) => element.type === 'button' && textContent(element.props.children) === 'Ruxsatlarni tekshirish');
    expect(button().props.disabled).toBe(true);
    const recipients = [
      ['Guruhdosh 1', 'editor'], ['Guruhdosh 2', 'editor'], ['Guruhdosh 3', 'editor'],
      ['Ustoz', 'commenter'], ['Qolgan internet foydalanuvchilari', 'restricted'],
    ];
    for (const [label, value] of recipients) {
      const select = findElement(tree, (element) => element.type === 'select' && element.props['aria-label'] === label);
      (select.props.onChange as (event: { target: { value: string } }) => void)({ target: { value } });
      tree = render(activity('sharing', task), onComplete).tree;
    }
    expect(button().props.disabled).toBe(false);
    clickButton(tree, 'Ruxsatlarni tekshirish');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('requires both tabs, a return to the school tab, and a shared-computer sign-out', () => {
    const onComplete = vi.fn();
    const task = 'Bir tabda maktab sayti, ikkinchisida lug‘atni oching; birinchi tabga qayting va umumiy kompyuterda xavfsiz chiqing.';
    let tree = render(activity('browser', task), onComplete).tree;
    clickButton(tree, 'Maktab saytini birinchi tabda ochish');
    tree = render(activity('browser', task), onComplete).tree;
    const openDictionary = findElement(tree, (element) => element.type === 'button' && textContent(element.props.children) === 'Lug‘atni yangi tabda ochish');
    expect(openDictionary.props.disabled).toBe(false);
    (openDictionary.props.onClick as () => void)();
    tree = render(activity('browser', task), onComplete).tree;
    clickButton(tree, 'Maktab sayti');
    tree = render(activity('browser', task), onComplete).tree;
    expect(onComplete).not.toHaveBeenCalled();
    clickButton(tree, 'Umumiy kompyuterda hisobdan chiqish');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('distinguishes download from uploading a response to the correct course', () => {
    const onComplete = vi.fn();
    const task = 'Rasmiy dars portalidan PDF topshiriqni yuklab oling, keyin javobni portalga yuboring.';
    let tree = render(activity('browser', task), onComplete).tree;
    clickButton(tree, 'Rasmiy portaldan topshiriq.pdf ni Yuklamalar papkasiga olish');
    tree = render(activity('browser', task), onComplete).tree;
    const filename = findElement(tree, (element) => element.type === 'input' && element.props.placeholder === 'Javob.docx');
    (filename.props.onChange as (event: { target: { value: string } }) => void)({ target: { value: 'Javob.docx' } });
    tree = render(activity('browser', task), onComplete).tree;
    const destination = findElement(tree, (element) => element.type === 'select' && element.props['aria-label'] === 'Qabul qiluvchi joy');
    (destination.props.onChange as (event: { target: { value: string } }) => void)({ target: { value: 'course' } });
    tree = render(activity('browser', task), onComplete).tree;
    clickButton(tree, 'Javobni kurs portaliga yuklash');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('requires a five-slide outline before saving the presentation', () => {
    const onComplete = vi.fn();
    let tree = render(activity('slides', 'Navro‘z uchun besh slaydli reja tuzing.'), onComplete).tree;
    const outline = findElement(tree, (element) => element.type === 'textarea');
    (outline.props.onChange as (event: { target: { value: string } }) => void)({ target: { value: 'Kirish\nAn’ana\nTayyorgarlik\nReja' } });
    tree = render(activity('slides'), onComplete).tree;
    const save = findElement(tree, (element) => element.type === 'button' && textContent(element.props.children) === 'Besh slaydli rejani saqlash');
    expect(save.props.disabled).toBe(true);
    const currentOutline = findElement(tree, (element) => element.type === 'textarea');
    (currentOutline.props.onChange as (event: { target: { value: string } }) => void)({ target: { value: 'Kirish\nAn’ana\nTayyorgarlik\nReja\nXulosa' } });
    tree = render(activity('slides'), onComplete).tree;
    clickButton(tree, 'Besh slaydli rejani saqlash');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
