import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const file = (path) => new URL('../' + path, import.meta.url);
const MODULES = {
  1: {
    curriculum: 'content/math/curriculum.json',
    published: 'content/math/published.json',
    migration: 'supabase/migrations/20261212190133_math_curriculum_module_01.sql',
    tag: 'm1',
    prior: [],
  },
  2: {
    curriculum: 'content/math/module-02.json',
    published: 'content/math/published-module-02.json',
    migration: 'supabase/migrations/20261213223000_math_curriculum_module_02.sql',
    tag: 'm2',
    prior: ['content/math/published.json'],
  },
  3: {
    curriculum: 'content/math/module-03.json',
    published: 'content/math/published-module-03.json',
    migration: 'supabase/migrations/20261213234000_math_curriculum_module_03.sql',
    tag: 'm3',
    prior: ['content/math/published.json', 'content/math/published-module-02.json'],
  },
  4: {
    curriculum: 'content/math/module-04.json',
    published: 'content/math/published-module-04.json',
    migration: 'supabase/migrations/20261214090000_math_curriculum_module_04.sql',
    tag: 'm4',
    prior: ['content/math/published.json', 'content/math/published-module-02.json',
      'content/math/published-module-03.json'],
  },
  5: {
    curriculum: 'content/math/module-05.json',
    published: 'content/math/published-module-05.json',
    migration: 'supabase/migrations/20261214093000_math_curriculum_module_05.sql',
    tag: 'm5',
    prior: ['content/math/published.json', 'content/math/published-module-02.json',
      'content/math/published-module-03.json', 'content/math/published-module-04.json'],
  },
  6: {
    curriculum: 'content/math/module-06.json',
    published: 'content/math/published-module-06.json',
    migration: 'supabase/migrations/20261214096000_math_curriculum_module_06.sql',
    tag: 'm6',
    prior: ['content/math/published.json', 'content/math/published-module-02.json',
      'content/math/published-module-03.json', 'content/math/published-module-04.json',
      'content/math/published-module-05.json'],
  },
  7: {
    curriculum: 'content/math/module-07.json',
    published: 'content/math/published-module-07.json',
    migration: 'supabase/migrations/20261214099000_math_curriculum_module_07.sql',
    tag: 'm7',
    prior: ['content/math/published.json', 'content/math/published-module-02.json',
      'content/math/published-module-03.json', 'content/math/published-module-04.json',
      'content/math/published-module-05.json', 'content/math/published-module-06.json'],
  },
  8: {
    curriculum: 'content/math/module-08.json',
    published: 'content/math/published-module-08.json',
    migration: 'supabase/migrations/20261214102000_math_curriculum_module_08.sql',
    tag: 'm8',
    prior: ['content/math/published.json', 'content/math/published-module-02.json',
      'content/math/published-module-03.json', 'content/math/published-module-04.json',
      'content/math/published-module-05.json', 'content/math/published-module-06.json',
      'content/math/published-module-07.json'],
  },
  9: {
    curriculum: 'content/math/module-09.json',
    published: 'content/math/published-module-09.json',
    migration: 'supabase/migrations/20261214105000_math_curriculum_module_09.sql',
    tag: 'm9',
    prior: ['content/math/published.json', 'content/math/published-module-02.json',
      'content/math/published-module-03.json', 'content/math/published-module-04.json',
      'content/math/published-module-05.json', 'content/math/published-module-06.json',
      'content/math/published-module-07.json', 'content/math/published-module-08.json'],
  },
  10: {
    curriculum: 'content/math/module-10.json',
    published: 'content/math/published-module-10.json',
    migration: 'supabase/migrations/20261214108000_math_curriculum_module_10.sql',
    tag: 'm10',
    prior: ['content/math/published.json', 'content/math/published-module-02.json',
      'content/math/published-module-03.json', 'content/math/published-module-04.json',
      'content/math/published-module-05.json', 'content/math/published-module-06.json',
      'content/math/published-module-07.json', 'content/math/published-module-08.json',
      'content/math/published-module-09.json'],
  },
  11: {
    curriculum: 'content/math/module-11.json',
    published: 'content/math/published-module-11.json',
    migration: 'supabase/migrations/20261214111000_math_curriculum_module_11.sql',
    tag: 'm11',
    prior: ['content/math/published.json', 'content/math/published-module-02.json',
      'content/math/published-module-03.json', 'content/math/published-module-04.json',
      'content/math/published-module-05.json', 'content/math/published-module-06.json',
      'content/math/published-module-07.json', 'content/math/published-module-08.json',
      'content/math/published-module-09.json', 'content/math/published-module-10.json'],
  },
  12: {
    curriculum: 'content/math/module-12.json',
    published: 'content/math/published-module-12.json',
    migration: 'supabase/migrations/20261214114000_math_curriculum_module_12.sql',
    tag: 'm12',
    prior: ['content/math/published.json', 'content/math/published-module-02.json',
      'content/math/published-module-03.json', 'content/math/published-module-04.json',
      'content/math/published-module-05.json', 'content/math/published-module-06.json',
      'content/math/published-module-07.json', 'content/math/published-module-08.json',
      'content/math/published-module-09.json', 'content/math/published-module-10.json',
      'content/math/published-module-11.json'],
  },
};
const moduleArg = process.argv.find((arg) => arg.startsWith('--module='));
const currentModule = MODULES[moduleArg ? Number(moduleArg.slice('--module='.length)) : 1];
assert(currentModule, 'unknown module: ' + moduleArg);
const curriculum = JSON.parse(readFileSync(file(currentModule.curriculum), 'utf8'));
const publishedPath = currentModule.published;
const migrationPath = currentModule.migration;
const moduleTag = currentModule.tag;
const checking = process.argv.includes('--check');
const skipLegacyMigration = process.argv.includes('--no-legacy-migration');
const courseId = curriculum.courseId;
const existingSkillIds = new Set(['skill_math_addition', 'skill_math_multiplication', 'skill_math_algebra',
  'skill_math_equations', 'skill_math_functions', 'skill_math_graphs', 'skill_math_trigonometry',
  'skill_math_analysis']);
const skillIds = new Set(curriculum.skills.map((skill) => skill.id));

function output(path, text) {
  if (checking) assert.equal(readFileSync(file(path), 'utf8').replaceAll('\r\n', '\n'), text, path);
  else writeFileSync(file(path), text);
}

const n = (value) => Number(String(value).replace(',', '.').replaceAll('−', '-'));

assert(curriculum.lessons.length >= 5, 'a module needs at least five lessons');
assert.equal(new Set(curriculum.lessons.map((lesson) => lesson.id)).size, curriculum.lessons.length);
assert.equal(new Set(curriculum.lessons.map((lesson) => lesson.node)).size, curriculum.lessons.length);

const lessons = curriculum.lessons.map((lesson) => {
  const { id, node, skill: skillId, title, summary, minutes } = lesson;
  assert(skillIds.has(skillId) || existingSkillIds.has(skillId), id + ': unknown skill');
  for (const field of ['hook', 'rule', 'example', 'guided', 'recall', 'finish']) {
    assert.equal(typeof lesson[field], 'string', id + ': missing ' + field);
    assert(lesson[field].length > 40, id + ': ' + field + ' is too short');
  }
  assert.equal(lesson.checks.length, 5, id + ': a mastery objective needs five checks');
  const checkpoints = lesson.checks.map((check) => check.checkpoint).join(',');
  assert.equal(checkpoints, 'application,application,application,retrieval,retrieval',
    id + ': the first three checks apply the rule, the last two retrieve it');
  const questionIds = lesson.checks.map((check, position) => 'q_pilot_' + id + '_' + (position + 1));
  assert.equal(new Set(questionIds).size, 5);
  lesson.checks.forEach((check, position) => {
    assert(check.text.length > 3, id + ': check ' + (position + 1) + ' has no text');
    assert.equal(new Set(check.options).size, check.options.length, id + ': duplicate option');
    assert(Number.isInteger(check.correctIndex) && check.correctIndex >= 0
      && check.correctIndex < check.options.length, id + ': correctIndex out of range');
    assert(check.explanation.length > 10, id + ': check ' + (position + 1) + ' has no explanation');
    if (check.verify) {
      const verify = new Function('answer', 'n', 'return (' + check.verify + ');');
      assert.equal(verify(check.options[check.correctIndex], n), true,
        id + ': check ' + (position + 1) + ' verify failed: ' + check.verify);
    }
  });
  const step = (stepNumber, type, suffix, stepTitle, content, extras = {}) => ({
    id: id + '_' + moduleTag + '_' + suffix, stepNumber, type, title: stepTitle, content, ...extras,
  });
  const question = (position) => {
    const check = lesson.checks[position];
    return {
      id: questionIds[position],
      text: check.text,
      ...(check.textRu ? { textRu: check.textRu } : {}),
      options: check.options,
      ...(Array.isArray(check.optionsRu) ? { optionsRu: check.optionsRu } : {}),
      correctIndex: check.correctIndex,
      explanation: check.explanation,
      ...(check.explanationRu ? { explanationRu: check.explanationRu } : {}),
      difficulty: 'easy',
    };
  };
  return {
    id, node, courseId, skillId, title,
    ...(lesson.titleRu ? { titleRu: lesson.titleRu } : {}),
    summary,
    ...(lesson.summaryRu ? { summaryRu: lesson.summaryRu } : {}),
    ...(lesson.translationSource ? { translationSource: lesson.translationSource } : {}),
    estimatedMinutes: minutes,
    steps: [
      step(1, 'concept', 'hook', 'Maqsad va tushuncha', lesson.hook, {
        ...(lesson.hookRu ? { titleRu: 'Цель и понятие', contentRu: lesson.hookRu } : {}),
      }),
      step(2, 'concept', 'rule', 'Qoida', lesson.rule, {
        ...(lesson.ruleRu ? { titleRu: 'Правило', contentRu: lesson.ruleRu } : {}),
      }),
      step(3, 'visual_example', 'example', 'Ishlangan misol', lesson.example, {
        ...(lesson.exampleRu ? { titleRu: 'Разобранный пример', contentRu: lesson.exampleRu } : {}),
      }),
      ...lesson.checks.map((check, position) => step(4 + position, 'interactive_question', 'q' + (position + 1),
        position < 3 ? 'Mustaqil mashq' : 'Eslab qo‘llang',
        position < 3 ? 'Qoidadan foydalanib javobni tanlang.' : 'Qoidani xotiradan eslab, yangi misolda qo‘llang.',
        {
          ...(check.textRu ? {
            titleRu: position < 3 ? 'Самостоятельная практика' : 'Вспомните и примените',
            contentRu: position < 3
              ? 'Используйте правило и выберите правильный ответ.'
              : 'Вспомните правило по памяти и примените его в новом примере.',
          } : {}),
          masteryCheckpoint: check.checkpoint,
          interactiveQuestion: question(position),
        })),
      step(9, 'visual_example', 'guided', 'Birga mashq qilamiz', lesson.guided, {
        ...(lesson.guidedRu ? { titleRu: 'Решаем вместе', contentRu: lesson.guidedRu } : {}),
      }),
      step(10, 'concept', 'recall', 'Qoidani eslang', lesson.recall, {
        ...(lesson.recallRu ? { titleRu: 'Вспомните правило', contentRu: lesson.recallRu } : {}),
      }),
      step(11, 'concept', 'finish', 'Darsni yakunlash', lesson.finish, {
        ...(lesson.finishRu ? { titleRu: 'Завершение урока', contentRu: lesson.finishRu } : {}),
      }),
    ],
  };
});

const orderStart = curriculum.roadmapOrderStart;
assert(Number.isInteger(orderStart) && orderStart > 0, 'the module needs a roadmap order start');
// A module continues the previous one: only the foundational pilot chain may start without prerequisites.
const priorChainEnd = currentModule.prior.length
  ? JSON.parse(readFileSync(file(currentModule.prior.at(-1)), 'utf8')).roadmap.at(-1).id
  : null;
const roadmap = lessons.map((lesson, index) => ({
  id: lesson.node, courseId, skillId: lesson.skillId,
  title: lesson.title,
  ...(lesson.titleRu ? { titleRu: lesson.titleRu } : {}),
  description: lesson.summary,
  ...(lesson.summaryRu ? { descriptionRu: lesson.summaryRu } : {}),
  prerequisites: index ? [lessons[index - 1].node] : priorChainEnd ? [priorChainEnd] : [],
  targetLessonId: lesson.id, estimatedMinutes: lesson.estimatedMinutes,
  order: orderStart + index, requiredScore: 80,
}));
const newNodes = roadmap.map((node) => node.id);
const pilotNodeIds = ['node_math_addition', 'node_math_multiplication', 'node_math_expressions',
  'node_math_eq', 'node_math_func', 'node_math_graphs', 'node_math_alg'];
// Each module migration redefines the objectives view, so every earlier module's nodes must stay listed.
const priorNodeIds = [...pilotNodeIds, ...currentModule.prior.flatMap((path) =>
  JSON.parse(readFileSync(file(path), 'utf8')).roadmap.map((node) => node.id))];
const objectiveNodeIds = [...priorNodeIds, ...newNodes];

const jsonRows = (rows) => rows.map((row) => '    ' + JSON.stringify(row)).join(',\n');
output(publishedPath, '{\n  "lessons": [\n' + jsonRows(lessons)
  + '\n  ],\n  "roadmap": [\n' + jsonRows(roadmap) + '\n  ]\n}\n');

const q = (value) => "'" + value.replaceAll("'", "''") + "'";
const j = (value) => q(JSON.stringify(value)) + '::jsonb';
const tuples = (rows) => rows.map((row) => '  (' + row.join(', ') + ')').join(',\n');
const skillRows = curriculum.skills.map((skill) => [q(skill.id), q(courseId), q(skill.name), q(skill.code),
  q(skill.description), skill.order, q(skill.icon)]);
const lessonRows = lessons.map((lesson) => [q(lesson.id), q(courseId), q(lesson.skillId), q(lesson.title),
  q(lesson.summary), lesson.estimatedMinutes, j(lesson.steps), 'true', 'false']);
const nodeRows = roadmap.map((node) => [q(node.id), q(courseId), q(node.skillId), q(node.title),
  q(node.description), j(node.prerequisites), node.requiredScore, q(node.targetLessonId),
  node.estimatedMinutes, node.order]);
const objectiveIds = objectiveNodeIds.map((id, index) => (index ? '    ' : '') + q(id)).join(',\n');

const migration = '-- Generated by scripts/prepare-math-curriculum.mjs.\nBEGIN;\n' + [
  skillRows.length
    ? 'INSERT INTO public.skills (id, course_id, name, code, description, order_index, icon_name)\nVALUES\n'
      + tuples(skillRows)
      + '\nON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, code = EXCLUDED.code,\n'
      + '  description = EXCLUDED.description, order_index = EXCLUDED.order_index, icon_name = EXCLUDED.icon_name;'
    : null,
  'INSERT INTO public.lessons (id, course_id, skill_id, title, summary, estimated_minutes, steps, is_published, is_archived)\nVALUES\n'
    + tuples(lessonRows)
    + '\nON CONFLICT (id) DO UPDATE SET skill_id = EXCLUDED.skill_id, title = EXCLUDED.title,\n'
    + '  summary = EXCLUDED.summary, estimated_minutes = EXCLUDED.estimated_minutes, steps = EXCLUDED.steps,\n'
    + '  is_published = true, is_archived = false, updated_at = now()\n'
    + "WHERE public.lessons.course_id = 'course_math_01';",
  'INSERT INTO public.roadmap_nodes (id, course_id, skill_id, title, description, prerequisites, required_score, target_lesson_id, estimated_minutes, order_index)\nVALUES\n'
    + tuples(nodeRows)
    + '\nON CONFLICT (id) DO UPDATE SET skill_id = EXCLUDED.skill_id, title = EXCLUDED.title,\n'
    + '  description = EXCLUDED.description, prerequisites = EXCLUDED.prerequisites, required_score = EXCLUDED.required_score,\n'
    + '  target_lesson_id = EXCLUDED.target_lesson_id, estimated_minutes = EXCLUDED.estimated_minutes,\n'
    + '  order_index = EXCLUDED.order_index, is_active = true\n'
    + "WHERE public.roadmap_nodes.course_id = 'course_math_01';",
  // Explicit column list: n.* would include columns added to roadmap_nodes later
  // (title_ru, module_id, ...) and CREATE OR REPLACE VIEW cannot rename existing
  // view columns, which breaks on databases where the view already exists.
  'CREATE OR REPLACE VIEW bilimyol_private.math_pilot_objectives AS\n'
    + "SELECT n.id, n.course_id, n.skill_id, n.title, n.description, n.prerequisites, n.required_score,\n"
    + "  n.is_reinforcement, n.target_lesson_id, n.estimated_minutes, n.order_index, n.is_active,\n"
    + "  n.id = 'node_math_alg' AS is_optional\n"
    + 'FROM public.roadmap_nodes n\n'
    + 'JOIN public.lessons l ON l.id = n.target_lesson_id AND l.course_id = n.course_id\n'
    + "WHERE n.course_id = 'course_math_01' AND n.is_active AND NOT n.is_reinforcement\n"
    + '  AND l.is_published AND NOT l.is_archived\n'
    + '  AND n.id IN (\n' + objectiveIds + ');',
  'REVOKE ALL ON bilimyol_private.math_pilot_objectives FROM PUBLIC, anon, authenticated;',
  'DO $$\nBEGIN\n  IF (SELECT count(*) FROM bilimyol_private.math_pilot_objectives) <> '
    + objectiveNodeIds.length + ' OR EXISTS (\n'
    + '    SELECT 1 FROM bilimyol_private.math_pilot_objectives n\n'
    + '    JOIN public.lessons l ON l.id = n.target_lesson_id\n'
    + '    JOIN public.skills s ON s.id = n.skill_id\n'
    + '    CROSS JOIN bilimyol_private.math_pilot_policy p\n'
    + '    WHERE s.course_id <> n.course_id\n'
    + '      OR n.skill_id <> l.skill_id\n'
    + "      OR (n.id NOT IN ('node_math_addition', 'node_math_counting') AND jsonb_array_length(n.prerequisites) = 0)\n"
    + '      OR EXISTS (\n'
    + '        SELECT 1 FROM jsonb_array_elements_text(n.prerequisites) AS dep(id)\n'
    + '        LEFT JOIN bilimyol_private.math_pilot_objectives parent ON parent.id = dep.id\n'
    + '        WHERE parent.id IS NULL OR parent.order_index >= n.order_index OR parent.is_optional\n'
    + '      )\n'
    + '      OR (\n'
    + '        SELECT count(DISTINCT item.question_id) < p.min_items OR count(DISTINCT item.checkpoint) < p.min_checkpoints\n'
    + '        FROM bilimyol_private.math_pilot_items item WHERE item.lesson_id = l.id\n'
    + '      )\n'
    + '  ) OR EXISTS (\n'
    + '    SELECT question_id FROM bilimyol_private.math_pilot_items GROUP BY question_id HAVING count(*) > 1\n'
    + '  ) THEN\n'
    + "    RAISE EXCEPTION 'Matematika o‘quv yo‘lining dars, bog‘liqlik yoki savol xaritasi noto‘g‘ri.';\n"
    + '  END IF;\nEND;\n$$;',
  'NOTIFY pgrst, \'reload schema\';',
  'COMMIT;',
].filter(Boolean).join('\n\n') + '\n';
if (!skipLegacyMigration) output(migrationPath, migration);
console.log(lessons.length + ' lessons and ' + roadmap.length + ' roadmap nodes '
  + (checking ? 'verified.' : 'generated.'));
