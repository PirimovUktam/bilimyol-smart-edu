import catalog from '../../../content/computer-literacy/catalog.json';
import type { Course } from '@/domain/entities/Course';
import type { Skill } from '@/domain/entities/Skill';

const raw = catalog as unknown as {
  id: string;
  title: string;
  description: string;
  iconName: string;
  primaryColor: string;
  secondaryColor: string;
  starterLessonId: string;
  foundationLessonIds: string[];
  skills: Omit<Skill, 'courseId'>[];
  lessons: string[];
};

const SKILL_RU_TRANSLATIONS: Record<string, { nameRu: string; descriptionRu: string }> = {
  skill_computer_00: {
    nameRu: 'Первый шаг к компьютерной грамотности',
    descriptionRu: 'Базовое знакомство с компьютером, безопасным включением и первыми действиями.',
  },
  skill_computer_01: {
    nameRu: 'Устройство компьютера и его функции',
    descriptionRu: 'Основные аппаратные компоненты компьютера, периферия и их назначение.',
  },
  skill_computer_02: {
    nameRu: 'Работа с мышью и клавиатурой',
    descriptionRu: 'Уверенное управление мышью, ввод текста и полезные сочетания клавиш.',
  },
  skill_computer_03: {
    nameRu: 'Операционная система Windows 11',
    descriptionRu: 'Рабочий стол, панель задач, окна и базовые параметры Windows 11.',
  },
  skill_computer_04: {
    nameRu: 'Работа с файлами и папками',
    descriptionRu: 'Создание, переименование, копирование, поиск и организация файлов.',
  },
  skill_computer_05: {
    nameRu: 'Работа с программами и приложениями',
    descriptionRu: 'Запуск, установка, переключение и безопасное закрытие приложений.',
  },
  skill_computer_06: {
    nameRu: 'Интернет и работа в браузере',
    descriptionRu: 'Навигация по сайтам, вкладки, закладки и безопасный поиск информации.',
  },
  skill_computer_07: {
    nameRu: 'Электронная почта и онлайн-общение',
    descriptionRu: 'Отправка и чтение писем, вложения и культура цифрового общения.',
  },
  skill_computer_08: {
    nameRu: 'Работа с офисными программами',
    descriptionRu: 'Создание простых текстовых документов, таблиц и презентаций.',
  },
  skill_computer_09: {
    nameRu: 'Компьютерная безопасность и цифровая грамотность',
    descriptionRu: 'Надёжные пароли, защита от фишинга и бережное отношение к личным данным.',
  },
  skill_computer_10: {
    nameRu: 'Решение проблем и итоговый проект',
    descriptionRu: 'Диагностика типовых неполадок и выполнение практического итогового задания.',
  },
};

export const COMPUTER_LITERACY_COURSE: Course = {
  id: raw.id,
  title: raw.title,
  titleRu: 'Компьютерная грамотность',
  subject: 'it',
  description: raw.description,
  descriptionRu: 'Практический пошаговый курс для начинающих: устройство компьютера, Windows 11, файлы, интернет, почта, офисные программы и цифровая безопасность.',
  iconName: raw.iconName,
  primaryColor: raw.primaryColor,
  secondaryColor: raw.secondaryColor,
  skills: raw.skills.map((skill) => skill.id),
  lessons: raw.lessons,
  starterLessonId: raw.starterLessonId,
  foundationLessonIds: raw.foundationLessonIds,
};

export const COMPUTER_LITERACY_SKILLS: Skill[] = raw.skills.map((skill) => ({
  ...skill,
  nameRu: skill.nameRu ?? SKILL_RU_TRANSLATIONS[skill.id]?.nameRu ?? skill.name,
  descriptionRu: skill.descriptionRu ?? SKILL_RU_TRANSLATIONS[skill.id]?.descriptionRu ?? skill.description,
  courseId: raw.id,
}));
