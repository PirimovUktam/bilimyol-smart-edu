import 'package:flutter/material.dart';

import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';
import '../../core/widgets/app_button.dart';
import '../../domain/entities/lesson.dart';
import 'computer_literacy_motion_widget.dart';

typedef _ScenarioDecision = ({
  String id,
  String prompt,
  String answer,
  String feedback,
  Map<String, String> choices,
});

class ComputerLiteracyVisualWidget extends StatefulWidget {
  const ComputerLiteracyVisualWidget({
    required this.visual,
    this.lessonId,
    super.key,
  });

  final ComputerLessonVisual visual;
  final String? lessonId;

  @override
  State<ComputerLiteracyVisualWidget> createState() =>
      _ComputerLiteracyVisualWidgetState();
}

class _ComputerLiteracyVisualWidgetState
    extends State<ComputerLiteracyVisualWidget> {
  int _selected = 0;

  @override
  void didUpdateWidget(covariant ComputerLiteracyVisualWidget oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.visual.title != widget.visual.title) _selected = 0;
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final visual = widget.visual;
    final isInteractive = !const {
      'flow',
      'hierarchy',
      'spreadsheet',
    }.contains(visual.kind);
    final visualContent = visual.kind == 'flow'
        ? _buildFlow(visual.labels, c)
        : visual.kind == 'hierarchy'
        ? _buildHierarchy(visual.labels, c)
        : visual.kind == 'spreadsheet'
        ? _buildSheet(visual.labels, c)
        : _buildChoices(visual.labels, c);
    final altText = visual.altText.trim();
    final accessibleVisual = altText.isEmpty
        ? visualContent
        : Semantics(
            key: const ValueKey('computer_literacy_visual_semantics'),
            container: true,
            label: altText,
            image: !isInteractive,
            excludeSemantics: !isInteractive,
            explicitChildNodes: isInteractive,
            child: visualContent,
          );
    return Card(
      color: c.paper,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: c.hairline),
      ),
      child: SingleChildScrollView(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                visual.title,
                style: AppTypography.ui(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: c.ink,
                ),
              ),
              const SizedBox(height: 12),
              accessibleVisual,
              const SizedBox(height: 10),
              Semantics(
                liveRegion: true,
                child: Text(
                  visual.caption,
                  style: AppTypography.ui(
                    fontSize: 13,
                    height: 1.45,
                    color: c.slatefine,
                  ),
                ),
              ),
              if (widget.lessonId != null)
                ComputerLiteracyMotionWidget(lessonId: widget.lessonId!),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildFlow(List<String> labels, AppSemanticColors c) => Column(
    children: [
      for (var i = 0; i < labels.length; i++) ...[
        Container(
          width: double.infinity,
          constraints: const BoxConstraints(minHeight: 48),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(
            color: c.subtle,
            borderRadius: BorderRadius.circular(12),
          ),
          child: Row(
            children: [
              CircleAvatar(
                radius: 13,
                backgroundColor: c.brand,
                child: Text(
                  '${i + 1}',
                  style: AppTypography.ui(
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                    color: c.paper,
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  labels[i],
                  style: AppTypography.ui(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: c.ink,
                  ),
                ),
              ),
            ],
          ),
        ),
        if (i < labels.length - 1)
          Icon(Icons.south_rounded, color: c.brand, size: 20),
      ],
    ],
  );

  Widget _buildHierarchy(List<String> labels, AppSemanticColors c) => Column(
    children: [
      for (var i = 0; i < labels.length; i++)
        Padding(
          padding: EdgeInsetsDirectional.only(
            start: (i.clamp(0, 3) * 12).toDouble(),
            bottom: 6,
          ),
          child: Container(
            width: double.infinity,
            constraints: const BoxConstraints(minHeight: 44),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: c.subtle,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Row(
              children: [
                Icon(Icons.folder_outlined, color: c.brand, size: 18),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    labels[i],
                    style: AppTypography.ui(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: c.ink,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
    ],
  );

  Widget _buildSheet(List<String> labels, AppSemanticColors c) => Column(
    children: [
      for (var i = 0; i < labels.length; i++)
        Container(
          width: double.infinity,
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          decoration: BoxDecoration(
            border: Border(bottom: BorderSide(color: c.hairline)),
          ),
          child: Row(
            children: [
              SizedBox(
                width: 28,
                child: Text(
                  String.fromCharCode(65 + i),
                  style: AppTypography.mono(fontSize: 11, color: c.slatefine),
                ),
              ),
              Expanded(
                child: Text(
                  labels[i],
                  style: AppTypography.ui(fontSize: 13, color: c.ink),
                ),
              ),
              Text(
                '${i + 1}',
                style: AppTypography.mono(fontSize: 11, color: c.slatefine),
              ),
            ],
          ),
        ),
    ],
  );

  Widget _buildChoices(List<String> labels, AppSemanticColors c) => Column(
    children: [
      for (var i = 0; i < labels.length; i++)
        Padding(
          padding: const EdgeInsets.only(bottom: 7),
          child: OutlinedButton(
            key: ValueKey('computer_visual_item_$i'),
            onPressed: () => setState(() => _selected = i),
            style: OutlinedButton.styleFrom(
              minimumSize: const Size.fromHeight(48),
              alignment: AlignmentDirectional.centerStart,
              backgroundColor: _selected == i ? c.brandSoft : c.subtle,
              side: BorderSide(color: _selected == i ? c.brand : c.hairline),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
              ),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            ),
            child: Row(
              children: [
                Icon(
                  widget.visual.kind == 'keyboard'
                      ? Icons.keyboard_alt_outlined
                      : Icons.memory_rounded,
                  color: c.brand,
                  size: 18,
                ),
                const SizedBox(width: 9),
                Expanded(
                  child: Text(
                    labels[i],
                    style: AppTypography.ui(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: c.ink,
                    ),
                  ),
                ),
                if (_selected == i)
                  Icon(
                    Icons.check_circle_rounded,
                    color: c.successText,
                    size: 18,
                  ),
              ],
            ),
          ),
        ),
      if (labels.isNotEmpty)
        Semantics(
          liveRegion: true,
          child: Text(
            'Tanlandi: ${labels[_selected.clamp(0, labels.length - 1)]}',
            style: AppTypography.ui(fontSize: 12, color: c.slatefine),
          ),
        ),
    ],
  );
}

class ComputerLiteracyPracticeWidget extends StatefulWidget {
  const ComputerLiteracyPracticeWidget({
    required this.activity,
    required this.uiLocale,
    required this.onCompleted,
    required this.onReset,
    super.key,
  });

  final ComputerLessonActivity activity;
  final String uiLocale;
  final VoidCallback onCompleted;
  final VoidCallback onReset;

  @override
  State<ComputerLiteracyPracticeWidget> createState() =>
      _ComputerLiteracyPracticeWidgetState();
}

class _ComputerLiteracyPracticeWidgetState
    extends State<ComputerLiteracyPracticeWidget> {
  final _firstController = TextEditingController();
  final _secondController = TextEditingController();
  final _chartTitleController = TextEditingController();
  final _firstFieldFocus = FocusNode();
  final _secondFieldFocus = FocusNode();
  final _expenseControllers = [
    TextEditingController(text: '12000'),
    TextEditingController(text: '8000'),
    TextEditingController(text: '5000'),
    TextEditingController(text: '4000'),
    TextEditingController(text: '6000'),
  ];
  final Set<String> _actions = {};
  final Set<String> _checked = {};
  final Map<String, String> _sharedPermissions = {};
  final Map<String, String> _scenarioAnswers = {};
  final List<String> _files = [
    'topshiriq.docx',
    'hisobot.docx',
    'rasm.png',
    'Jadval_may.xlsx',
    'dars.txt',
  ];
  final Set<String> _trashedFiles = {};
  final Set<String> _folders = {
    'Hujjatlar',
    'Yuklamalar',
    'Savat',
    'USB flesh-xotira',
  };
  final Set<String> _fileActionsDone = {};
  final List<String> _capstone = [
    'Virtual papka yaratish',
    'Hujjatni saqlash',
    'Hujjatni formatlash',
    'Jadval yaratish',
    'Yig‘indini hisoblash',
    'Taqdimot tayyorlash',
    'PDF nusxa tayyorlash',
    'Fayllarni papkaga joylash',
    'Ko‘ruvchi ruxsatini tanlash',
    'Shubhali xabarni aniqlash',
  ];
  String _selected = '';
  String _folder = 'Hujjatlar';
  String _formula = 'SUM';
  String _permission = 'Viewer';
  String _appSource = '';
  String _documentFormat = 'DOCX';
  String _windowMode = 'Oddiy';
  String _keyboardActiveWindow = 'Dars.docx';
  String _keyboardFeedback = '';
  String _clipboard = '';
  bool _mouseFileDropped = false;
  bool _strongPasswordExample = false;
  bool _verifiedOfficial = false;
  bool _attachment = false;
  bool _keyboardSecondField = false;
  bool _keyboardLocked = false;
  bool _keyboardShiftPending = false;
  bool _keyboardDeleteCorrectlyDone = false;
  bool _keyboardCorrected = false;
  bool _keyboardPastedCorrectly = false;
  bool _saved = false;
  int? _sumResult;
  int? _averageResult;
  bool _completed = false;
  bool _completedCallbackSent = false;

  @override
  void initState() {
    super.initState();
    _seedKeyboardText();
  }

  void _seedKeyboardText() {
    final task = widget.activity.task.toLowerCase();
    if (task.contains('bo‘sh joy qo‘shish')) {
      _firstController.text = 'salomdunyo';
    } else if (task.contains('matnni saqlang')) {
      _firstController.text = 'Maktab loyihasi';
    } else if (task.contains('takrorni tuzating')) {
      _firstController.text = 'Bugun dars dars boshlandi';
    } else {
      _firstController.text = 'Kompyuter';
    }
    _secondController.clear();
  }

  @override
  void didUpdateWidget(covariant ComputerLiteracyPracticeWidget oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.activity.task != widget.activity.task ||
        oldWidget.activity.kind != widget.activity.kind) {
      _reset();
    }
  }

  @override
  void dispose() {
    _firstController.dispose();
    _secondController.dispose();
    _chartTitleController.dispose();
    _firstFieldFocus.dispose();
    _secondFieldFocus.dispose();
    for (final controller in _expenseControllers) {
      controller.dispose();
    }
    super.dispose();
  }

  void _finish() {
    if (_completedCallbackSent || !mounted) return;
    setState(() {
      _completed = true;
      _completedCallbackSent = true;
    });
    widget.onCompleted();
  }

  TextEditingController get _activeKeyboardField =>
      _keyboardSecondField ? _secondController : _firstController;

  void _insertAtCursor(TextEditingController controller, String value) {
    final text = controller.text;
    var start = controller.selection.start;
    var end = controller.selection.end;
    if (start < 0 || end < 0) start = end = text.length;
    if (start > end) {
      final previousStart = start;
      start = end;
      end = previousStart;
    }
    final result = text.replaceRange(start, end, value);
    controller.value = TextEditingValue(
      text: result,
      selection: TextSelection.collapsed(offset: start + value.length),
    );
  }

  bool _moveKeyboardCursor(TextEditingController controller, int direction) {
    final selection = controller.selection;
    final offset = controller.selection.extentOffset < 0
        ? controller.text.length
        : controller.selection.extentOffset;
    final collapsedOffset = selection.isCollapsed
        ? offset
        : direction < 0
        ? selection.start < selection.end
              ? selection.start
              : selection.end
        : selection.start > selection.end
        ? selection.start
        : selection.end;
    final next = (collapsedOffset + direction).clamp(0, controller.text.length);
    if (selection.isCollapsed && next == collapsedOffset) return false;
    controller.selection = TextSelection.collapsed(offset: next);
    return true;
  }

  void _deleteAtCursor(
    TextEditingController controller, {
    required bool backward,
  }) {
    final text = controller.text;
    var start = controller.selection.start;
    var end = controller.selection.end;
    if (start < 0 || end < 0) start = end = text.length;
    if (start > end) {
      final previousStart = start;
      start = end;
      end = previousStart;
    }
    if (start == end) {
      if (backward && start > 0) {
        start--;
      } else if (!backward && end < text.length) {
        end++;
      } else {
        return;
      }
    }
    controller.value = TextEditingValue(
      text: text.replaceRange(start, end, ''),
      selection: TextSelection.collapsed(offset: start),
    );
  }

  void _reset() {
    setState(() {
      _seedKeyboardText();
      _chartTitleController.clear();
      const defaultExpenses = ['12000', '8000', '5000', '4000', '6000'];
      for (var index = 0; index < _expenseControllers.length; index++) {
        _expenseControllers[index].text = defaultExpenses[index];
      }
      _actions.clear();
      _checked.clear();
      _sharedPermissions.clear();
      _scenarioAnswers.clear();
      _files
        ..clear()
        ..addAll([
          'topshiriq.docx',
          'hisobot.docx',
          'rasm.png',
          'Jadval_may.xlsx',
          'dars.txt',
        ]);
      _trashedFiles.clear();
      _fileActionsDone.clear();
      _folders
        ..clear()
        ..addAll({'Hujjatlar', 'Yuklamalar', 'Savat', 'USB flesh-xotira'});
      _selected = '';
      _folder = 'Hujjatlar';
      _formula = 'SUM';
      _permission = 'Viewer';
      _appSource = '';
      _documentFormat = 'DOCX';
      _windowMode = 'Oddiy';
      _keyboardActiveWindow = 'Dars.docx';
      _keyboardFeedback = '';
      _keyboardSecondField = false;
      _keyboardLocked = false;
      _keyboardShiftPending = false;
      _keyboardDeleteCorrectlyDone = false;
      _keyboardCorrected = false;
      _keyboardPastedCorrectly = false;
      _mouseFileDropped = false;
      _clipboard = '';
      _strongPasswordExample = false;
      _verifiedOfficial = false;
      _attachment = false;
      _saved = false;
      _sumResult = null;
      _averageResult = null;
      _completed = false;
      _completedCallbackSent = false;
    });
    widget.onReset();
  }

  void _record(String action, {int required = 2}) {
    setState(() => _actions.add(action));
    if (_actions.length >= required) _finish();
  }

  Widget _label(String value, AppSemanticColors c, {double size = 13}) => Text(
    value,
    style: AppTypography.ui(fontSize: size, height: 1.4, color: c.ink),
  );

  Widget _textField(
    String label,
    TextEditingController controller,
    AppSemanticColors c, {
    int lines = 1,
    Key? key,
    FocusNode? focusNode,
    ValueChanged<String>? onChanged,
  }) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      _label(label, c),
      const SizedBox(height: 5),
      TextField(
        key: key,
        controller: controller,
        focusNode: focusNode,
        maxLines: lines,
        onChanged: onChanged ?? (_) => setState(() {}),
        decoration: InputDecoration(
          filled: true,
          fillColor: c.paper,
          contentPadding: const EdgeInsets.symmetric(
            horizontal: 12,
            vertical: 11,
          ),
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
          enabledBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(12),
            borderSide: BorderSide(color: c.hairline),
          ),
        ),
      ),
    ],
  );

  Widget _actionButton(String label, VoidCallback action) => Padding(
    padding: const EdgeInsetsDirectional.only(end: 8, bottom: 8),
    child: OutlinedButton(
      onPressed: action,
      style: OutlinedButton.styleFrom(minimumSize: const Size(44, 44)),
      child: Text(label),
    ),
  );

  Widget _keyboardButton(String key, String label, VoidCallback action) =>
      Padding(
        padding: const EdgeInsetsDirectional.only(end: 8, bottom: 8),
        child: OutlinedButton(
          key: ValueKey(key),
          onPressed: action,
          style: OutlinedButton.styleFrom(minimumSize: const Size(44, 44)),
          child: Text(label),
        ),
      );

  void _recordKeyboardTaskAction(String action, {required int required}) {
    _record(action, required: required);
  }

  void _handleKeyboardCorrection({bool deletionKeyAction = false}) {
    final changed = _firstController.text != 'Bugun dars dars boshlandi';
    final isCorrectSentence =
        _firstController.text.trim() == 'Bugun dars boshlandi';
    setState(() {
      if (deletionKeyAction && changed && isCorrectSentence) {
        _keyboardDeleteCorrectlyDone = true;
      }
      _keyboardCorrected = _keyboardDeleteCorrectlyDone && isCorrectSentence;
      _keyboardFeedback = _keyboardCorrected
          ? 'Takroriy so‘z olib tashlandi.'
          : 'Takroriy “dars” so‘zini o‘chirib, jumlani tekshiring.';
    });
    _finishKeyboardEditingIfReady();
  }

  void _finishKeyboardEditingIfReady() {
    if (_keyboardCorrected && _keyboardPastedCorrectly) _finish();
  }

  void _selectRepeatedKeyboardWord() {
    final text = _firstController.text;
    final first = text.indexOf('dars');
    final second = first < 0 ? -1 : text.indexOf('dars', first + 4);
    if (second < 0) return;
    final end = (second + 5).clamp(0, text.length);
    _firstController.selection = TextSelection(
      baseOffset: second,
      extentOffset: end,
    );
    setState(
      () => _keyboardFeedback =
          'Takroriy “dars” va undan keyingi bo‘sh joy belgilandi.',
    );
  }

  void _copyKeyboardSelection(TextEditingController controller) {
    final selection = controller.selection;
    if (selection.start < 0 || selection.end < 0 || selection.isCollapsed) {
      setState(
        () => _keyboardFeedback = 'Avval nusxalanadigan matnni belgilang.',
      );
      return;
    }
    final start = selection.start < selection.end
        ? selection.start
        : selection.end;
    final end = selection.start < selection.end
        ? selection.end
        : selection.start;
    setState(() {
      _clipboard = controller.text.substring(start, end);
      _keyboardFeedback = _clipboard.isEmpty
          ? 'Avval nusxalanadigan matnni belgilang.'
          : 'Tanlangan matn nusxalandi.';
    });
  }

  void _deleteKeyboardText({required bool backward}) {
    final before = _firstController.text;
    _deleteAtCursor(_firstController, backward: backward);
    if (_firstController.text != before) {
      _handleKeyboardCorrection(deletionKeyAction: true);
    } else {
      setState(
        () => _keyboardFeedback = backward
            ? 'Backspace uchun kursorni belgidan keyin qo‘ying.'
            : 'Delete uchun kursorni belgidan oldin qo‘ying.',
      );
    }
  }

  Widget _keyboardBasicsUi(AppSemanticColors c) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      _label(
        'Space, Shift, Tab va yo‘nalish tugmalarini vazifaga mos sinang.',
        c,
      ),
      const SizedBox(height: 8),
      _textField(
        'Birinchi maydon',
        _firstController,
        c,
        key: const ValueKey('computer_keyboard_first_field'),
      ),
      const SizedBox(height: 8),
      _textField(
        'Keyingi maydon',
        _secondController,
        c,
        key: const ValueKey('computer_keyboard_second_field'),
        focusNode: _secondFieldFocus,
      ),
      const SizedBox(height: 8),
      Wrap(
        children: [
          _keyboardButton('computer_keyboard_space', 'Space', () {
            _insertAtCursor(_activeKeyboardField, ' ');
            setState(() => _keyboardFeedback = 'Bo‘sh joy kiritildi.');
            _recordKeyboardTaskAction('space', required: 4);
          }),
          _keyboardButton('computer_keyboard_shift', 'Shift', () {
            setState(() {
              _keyboardShiftPending = true;
              _keyboardFeedback = 'Endi bitta harfni tanlang.';
            });
          }),
          _keyboardButton('computer_keyboard_letter', 'A / a', () {
            final wasShifted = _keyboardShiftPending;
            _insertAtCursor(_activeKeyboardField, wasShifted ? 'A' : 'a');
            setState(() {
              _keyboardShiftPending = false;
              _keyboardFeedback = wasShifted
                  ? 'Shift bilan katta A kiritildi.'
                  : 'Kichik a kiritildi. Katta harf uchun avval Shiftni bosing.';
            });
            if (wasShifted) {
              _recordKeyboardTaskAction('shift', required: 4);
            }
          }),
          _keyboardButton('computer_keyboard_cursor_left', '← kursor', () {
            if (_moveKeyboardCursor(_activeKeyboardField, -1)) {
              setState(() => _keyboardFeedback = 'Kursor chapga siljidi.');
              _recordKeyboardTaskAction('cursor', required: 4);
            } else {
              setState(
                () => _keyboardFeedback =
                    'Kursor chap chetda turibdi; avval matn kiriting.',
              );
            }
          }),
          _keyboardButton('computer_keyboard_cursor_right', '→ kursor', () {
            if (_moveKeyboardCursor(_activeKeyboardField, 1)) {
              setState(() => _keyboardFeedback = 'Kursor o‘ngga siljidi.');
              _recordKeyboardTaskAction('cursor', required: 4);
            } else {
              setState(
                () => _keyboardFeedback =
                    'Kursor o‘ng chetda turibdi; avval matn kiriting.',
              );
            }
          }),
          _keyboardButton('computer_keyboard_tab', 'Tab: keyingi maydon', () {
            setState(() {
              _keyboardSecondField = true;
              _keyboardFeedback = 'Keyingi maydon faollashdi.';
            });
            _secondFieldFocus.requestFocus();
            _recordKeyboardTaskAction('tab', required: 4);
          }),
        ],
      ),
      Text(
        'Bajarildi: ${_actions.length}/4',
        key: const ValueKey('computer_keyboard_task_progress'),
        style: AppTypography.ui(fontSize: 12, color: c.slatefine),
      ),
      Text(
        _keyboardFeedback.isEmpty
            ? 'To‘rtta vazifani bajaring.'
            : _keyboardFeedback,
        key: const ValueKey('computer_keyboard_task_feedback'),
        style: AppTypography.ui(fontSize: 12, color: c.slatefine),
      ),
    ],
  );

  Widget _keyboardShortcutsUi(AppSemanticColors c) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      _label(
        'Har bir yorliqni virtual oynada sinang; Windows+L haqiqiy qurilmani qulflamaydi.',
        c,
      ),
      const SizedBox(height: 8),
      _textField(
        'Saqlanadigan va nusxalanadigan matn',
        _firstController,
        c,
        key: const ValueKey('computer_keyboard_first_field'),
      ),
      Wrap(
        children: [
          _keyboardButton('computer_keyboard_save', 'Ctrl+S: saqlash', () {
            setState(() {
              _saved = true;
              _keyboardFeedback = 'Matn virtual hujjatga saqlandi.';
            });
            _recordKeyboardTaskAction('save', required: 4);
          }),
          _keyboardButton(
            'computer_keyboard_select_all',
            'Ctrl+A: tanlash',
            () {
              _firstController.selection = TextSelection(
                baseOffset: 0,
                extentOffset: _firstController.text.length,
              );
              setState(() => _keyboardFeedback = 'Matn to‘liq belgilandi.');
            },
          ),
          _keyboardButton('computer_keyboard_copy', 'Ctrl+C: nusxalash', () {
            final previousClipboard = _clipboard;
            _copyKeyboardSelection(_firstController);
            if (_clipboard.isNotEmpty && _clipboard != previousClipboard ||
                _firstController.selection.isValid &&
                    !_firstController.selection.isCollapsed &&
                    _clipboard.isNotEmpty) {
              _recordKeyboardTaskAction('copy', required: 4);
            }
          }),
          _keyboardButton(
            'computer_keyboard_alt_tab',
            'Alt+Tab: oynani almashtirish',
            () {
              setState(() {
                _keyboardActiveWindow = _keyboardActiveWindow == 'Dars.docx'
                    ? 'Hisobot.docx'
                    : 'Dars.docx';
                _keyboardFeedback = 'Faol oyna: $_keyboardActiveWindow';
              });
              _recordKeyboardTaskAction('alt_tab', required: 4);
            },
          ),
          _keyboardButton('computer_keyboard_lock', 'Windows+L: qulflash', () {
            setState(() {
              _keyboardLocked = true;
              _keyboardFeedback = 'Virtual qurilma qulflandi.';
            });
            _recordKeyboardTaskAction('lock', required: 4);
          }),
        ],
      ),
      if (_saved) _label('Maktab loyihasi.docx virtual hujjati saqlandi.', c),
      _label('Faol oyna: $_keyboardActiveWindow', c),
      _label('Qurilma holati: ${_keyboardLocked ? 'Qulflangan' : 'Ochiq'}', c),
      Text(
        _keyboardFeedback.isEmpty
            ? 'Saqlash, nusxalash, oynani almashtirish va qulflashni bajaring (${_actions.length}/4).'
            : '$_keyboardFeedback · ${_actions.length}/4',
        key: const ValueKey('computer_keyboard_task_feedback'),
        style: AppTypography.ui(fontSize: 12, color: c.slatefine),
      ),
    ],
  );

  Widget _keyboardEditingUi(AppSemanticColors c) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      _label(
        'Takroriy so‘zni belgilang va Backspace yoki Delete bilan olib tashlang.',
        c,
      ),
      const SizedBox(height: 8),
      _textField(
        'Xatoli jumla',
        _firstController,
        c,
        key: const ValueKey('computer_keyboard_first_field'),
        onChanged: (_) => _handleKeyboardCorrection(),
      ),
      const SizedBox(height: 8),
      _textField(
        'To‘g‘ri jumlani pastga qo‘ying',
        _secondController,
        c,
        key: const ValueKey('computer_keyboard_second_field'),
        focusNode: _secondFieldFocus,
      ),
      Wrap(
        children: [
          _keyboardButton(
            'computer_keyboard_select_duplicate',
            'Takroriy “dars”ni belgilang',
            _selectRepeatedKeyboardWord,
          ),
          _keyboardButton(
            'computer_keyboard_backspace',
            'Backspace',
            () => _deleteKeyboardText(backward: true),
          ),
          _keyboardButton(
            'computer_keyboard_delete',
            'Delete',
            () => _deleteKeyboardText(backward: false),
          ),
          _keyboardButton(
            'computer_keyboard_select_all',
            'Ctrl+A: jumlani tanlash',
            () {
              _firstController.selection = TextSelection(
                baseOffset: 0,
                extentOffset: _firstController.text.length,
              );
              setState(() => _keyboardFeedback = 'To‘g‘ri jumla belgilandi.');
            },
          ),
          _keyboardButton(
            'computer_keyboard_copy',
            'Ctrl+C: nusxalash',
            () => _copyKeyboardSelection(_firstController),
          ),
          _keyboardButton(
            'computer_keyboard_paste',
            'Ctrl+V: pastga qo‘yish',
            () {
              if (_clipboard.isEmpty) {
                setState(
                  () => _keyboardFeedback = 'Avval to‘g‘ri jumlani nusxalang.',
                );
                return;
              }
              _insertAtCursor(_secondController, _clipboard);
              setState(() {
                _keyboardSecondField = true;
                _keyboardPastedCorrectly =
                    _secondController.text.trim() == 'Bugun dars boshlandi';
                _keyboardFeedback = _keyboardPastedCorrectly
                    ? 'To‘g‘ri jumla pastga nusxalandi.'
                    : 'Pastdagi jumlani tekshiring.';
              });
              _secondFieldFocus.requestFocus();
              _finishKeyboardEditingIfReady();
            },
          ),
        ],
      ),
      Text(
        _keyboardFeedback.isEmpty
            ? 'Avval jumlani to‘g‘rilang, keyin to‘liq belgilang va nusxalang.'
            : _keyboardFeedback,
        key: const ValueKey('computer_keyboard_task_feedback'),
        style: AppTypography.ui(fontSize: 12, color: c.slatefine),
      ),
    ],
  );

  Widget _filesUi(AppSemanticColors c) {
    final task = widget.activity.task.toLowerCase();
    final create =
        task.contains('papk') && (task.contains('tuz') || task.contains('yar'));
    final restore = task.contains('tikla') || task.contains('qaytaring');
    final delete =
        task.contains('o‘chir') ||
        task.contains("o'chir") ||
        task.contains('savat') ||
        task.contains('recycle bin');
    final rename = task.contains('nomini') || task.contains('nomlang');
    final copy = task.contains('nusxa') || task.contains('zaxira');
    final zip = task.contains('zip') || task.contains('arxiv');
    final find = task.contains('topib') || task.contains('qaysi papkada');
    final operations = <String>[
      if (create) 'create',
      if (rename) 'rename',
      if (copy) 'copy',
      if (find) 'find',
      if (delete && restore) ...['delete', 'restore'],
      if (zip) 'zip',
      if (!create &&
          !rename &&
          !copy &&
          !find &&
          !(delete && restore) &&
          !delete &&
          !restore &&
          !zip)
        'move',
      if (delete && !restore) 'delete',
      if (restore && !delete) 'restore',
    ];
    if (operations.isEmpty) operations.add('move');
    final operationIndex = _fileActionsDone.length.clamp(
      0,
      operations.length - 1,
    );
    final operation = operations[operationIndex];
    final selectedFile = _selected.isNotEmpty
        ? _selected
        : (_files.isEmpty ? null : _files.first);
    void record(String action) {
      setState(() => _fileActionsDone.add(action));
      if (_fileActionsDone.length >= operations.length) _finish();
    }

    final options = [
      for (final folder in _folders)
        _actionButton(folder, () => setState(() => _folder = folder)),
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _label(
          'Virtual File Explorer · ushbu mashq haqiqiy fayllarga tegmaydi.',
          c,
        ),
        const SizedBox(height: 8),
        for (final file in [
          ..._files,
          ..._trashedFiles.where((file) => !_files.contains(file)),
        ])
          ListTile(
            dense: true,
            contentPadding: const EdgeInsets.symmetric(horizontal: 6),
            leading: Icon(
              _trashedFiles.contains(file)
                  ? Icons.delete_outline
                  : Icons.insert_drive_file_outlined,
            ),
            title: Text(file),
            subtitle: Text(_trashedFiles.contains(file) ? 'Savat' : _folder),
            selected: _selected == file,
            onTap: () => setState(() => _selected = file),
          ),
        Text(
          'Maqsad papka: $_folder',
          style: AppTypography.ui(fontSize: 12, color: c.slatefine),
        ),
        Wrap(children: options),
        if (operation == 'create' || operation == 'rename') ...[
          const SizedBox(height: 8),
          _textField(
            operation == 'create' ? 'Yangi papka nomi' : 'Fayl nomi',
            _firstController,
            c,
          ),
        ],
        const SizedBox(height: 8),
        AppButton(
          text: switch (operation) {
            'create' => 'Papka yaratish',
            'restore' => 'Savatdan tiklash',
            'delete' => 'Savatga o‘chirish',
            'rename' => 'Nomini saqlash',
            'copy' => 'Nusxa olish',
            'zip' => 'ZIP arxiv tayyorlash',
            'find' => 'Tanlangan faylni topish',
            _ => 'Papka ichiga ko‘chirish',
          },
          onPressed: () {
            if (operation == 'create') {
              final name = _firstController.text.trim();
              if (name.isEmpty || _folders.contains(name)) return;
              setState(() {
                _folders.add(name);
                _folder = name;
              });
              record('create');
            } else if (operation == 'restore' &&
                selectedFile != null &&
                _trashedFiles.contains(selectedFile)) {
              setState(() => _trashedFiles.remove(selectedFile));
              record('restore');
            } else if (operation == 'delete' && selectedFile != null) {
              setState(() => _trashedFiles.add(selectedFile));
              record('delete');
            } else if (operation == 'rename' &&
                selectedFile != null &&
                _firstController.text.trim().isNotEmpty) {
              final newName = '${_firstController.text.trim()}.docx';
              setState(() {
                final index = _files.indexOf(selectedFile);
                if (index < 0) return;
                _files[index] = newName;
                _selected = newName;
              });
              record('rename');
            } else if (operation == 'copy' && selectedFile != null) {
              setState(() => _files.add('Nusxa — $selectedFile'));
              record('copy');
            } else if (operation == 'zip' &&
                _files.any((file) => !_trashedFiles.contains(file))) {
              setState(() {
                _files.add('$_folder.zip');
                _selected = '$_folder.zip';
              });
              record('zip');
            } else if (operation == 'find' &&
                selectedFile != null &&
                selectedFile.toLowerCase().contains('jadval_may.xlsx')) {
              record('find');
            } else if (operation == 'move' &&
                selectedFile != null &&
                !_trashedFiles.contains(selectedFile)) {
              record('move');
            }
          },
        ),
        if (operations.length > 1)
          Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(
              'Bajarildi: ${_fileActionsDone.length}/${operations.length} bosqich',
              style: AppTypography.ui(fontSize: 12, color: c.slatefine),
            ),
          ),
      ],
    );
  }

  Widget _decisionChoice(AppSemanticColors c, _ScenarioDecision decision) {
    final selected = _scenarioAnswers[decision.id];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        DropdownButtonFormField<String>(
          key: ValueKey('computer_decision_${decision.id}'),
          initialValue: selected,
          isExpanded: true,
          decoration: InputDecoration(labelText: decision.prompt),
          items: decision.choices.entries
              .map(
                (entry) => DropdownMenuItem(
                  value: entry.key,
                  child: Text(entry.value),
                ),
              )
              .toList(growable: false),
          onChanged: (value) => setState(() {
            if (value == null) {
              _scenarioAnswers.remove(decision.id);
            } else {
              _scenarioAnswers[decision.id] = value;
            }
          }),
        ),
        if (selected != null)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Semantics(
              liveRegion: true,
              child: _label(
                selected == decision.answer
                    ? 'To‘g‘ri. ${decision.feedback}'
                    : decision.feedback,
                c,
                size: 12,
              ),
            ),
          ),
      ],
    );
  }

  Widget _decisionForm(
    AppSemanticColors c, {
    required String title,
    required String submitLabel,
    required List<_ScenarioDecision> decisions,
  }) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      _label(title, c),
      const SizedBox(height: 8),
      for (final decision in decisions) ...[
        _decisionChoice(c, decision),
        const SizedBox(height: 8),
      ],
      AppButton(
        text: submitLabel,
        onPressed:
            decisions.every(
              (decision) => _scenarioAnswers[decision.id] == decision.answer,
            )
            ? _finish
            : null,
      ),
    ],
  );

  Widget _body(AppSemanticColors c) {
    final activity = widget.activity;
    switch (activity.kind) {
      case 'mouse':
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _label(
              'Bir marta, ikki marta va uzoq bosishni sinang. So‘ng Dars.docx faylini Hujjatlar papkasiga sudrang.',
              c,
            ),
            const SizedBox(height: 10),
            GestureDetector(
              key: const ValueKey('computer_mouse_gestures'),
              onTap: () => _record('click', required: 4),
              onDoubleTap: () => _record('double_click', required: 4),
              onLongPress: () => _record('right_click', required: 4),
              child: Container(
                constraints: const BoxConstraints(minHeight: 110),
                width: double.infinity,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: c.subtle,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: c.hairline),
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.mouse_outlined, size: 32),
                    const SizedBox(height: 5),
                    Text(
                      'Bir marta · ikki marta · bosib turish',
                      textAlign: TextAlign.center,
                      style: AppTypography.ui(fontSize: 12, color: c.ink),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 8),
            DragTarget<String>(
              key: const ValueKey('computer_mouse_folder'),
              onAcceptWithDetails: (details) {
                if (details.data != 'Dars.docx' || _mouseFileDropped) return;
                setState(() => _mouseFileDropped = true);
                _record('drag', required: 4);
              },
              builder: (context, candidates, rejected) => Container(
                width: double.infinity,
                constraints: const BoxConstraints(minHeight: 64),
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: candidates.isNotEmpty ? c.subtle : c.paper,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: c.brand, width: 1.5),
                ),
                child: _mouseFileDropped
                    ? Text(
                        'Dars.docx Hujjatlar papkasiga joylandi.',
                        key: const ValueKey('computer_mouse_drop_result'),
                        textAlign: TextAlign.center,
                        style: AppTypography.ui(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: c.ink,
                        ),
                      )
                    : Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.folder_open_outlined),
                          Text(
                            'Hujjatlar papkasi — faylni shu yerga tashlang',
                            textAlign: TextAlign.center,
                            style: AppTypography.ui(fontSize: 12, color: c.ink),
                          ),
                        ],
                      ),
              ),
            ),
            const SizedBox(height: 6),
            Row(
              children: [
                Draggable<String>(
                  key: const ValueKey('computer_mouse_file'),
                  data: 'Dars.docx',
                  maxSimultaneousDrags: _mouseFileDropped ? 0 : 1,
                  feedback: Material(
                    color: Colors.transparent,
                    child: Chip(
                      avatar: const Icon(Icons.description_outlined),
                      label: const Text('Dars.docx'),
                    ),
                  ),
                  childWhenDragging: const Opacity(
                    opacity: 0.35,
                    child: Chip(label: Text('Dars.docx')),
                  ),
                  child: const Chip(
                    avatar: Icon(Icons.description_outlined),
                    label: Text('Dars.docx'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: OutlinedButton.icon(
                    key: const ValueKey('computer_mouse_move_file'),
                    onPressed: _mouseFileDropped
                        ? null
                        : () {
                            setState(() => _mouseFileDropped = true);
                            _record('drag', required: 4);
                          },
                    icon: const Icon(Icons.drive_file_move_outline),
                    label: const Text('Faylni papkaga ko‘chirish'),
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size(44, 44),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 4),
            Text(
              'Harakatlar: ${_actions.length}/4',
              key: const ValueKey('computer_mouse_progress'),
              style: AppTypography.ui(fontSize: 12, color: c.slatefine),
            ),
          ],
        );
      case 'keyboard':
        final keyboardTask = widget.activity.task.toLowerCase();
        if (keyboardTask.contains('bo‘sh joy qo‘shish')) {
          return _keyboardBasicsUi(c);
        }
        if (keyboardTask.contains('matnni saqlang')) {
          return _keyboardShortcutsUi(c);
        }
        if (keyboardTask.contains('takrorni tuzating')) {
          return _keyboardEditingUi(c);
        }
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _label(
              'Matnni yozing, keyin tugmalar vazifasini virtual boshqaruv bilan sinang.',
              c,
            ),
            const SizedBox(height: 8),
            _textField('Sinov matni', _firstController, c, lines: 2),
            const SizedBox(height: 8),
            Wrap(
              children: [
                _actionButton('Shift', () {
                  _firstController.text += 'A';
                  _record('shift', required: 3);
                }),
                _actionButton('Ctrl+A tanlash', () {
                  _firstController.selection = TextSelection(
                    baseOffset: 0,
                    extentOffset: _firstController.text.length,
                  );
                  setState(() => _keyboardFeedback = 'Matn to‘liq belgilandi.');
                  _record('ctrl_a', required: 3);
                }),
                _actionButton('Alt+Tab oynani almashtirish', () {
                  setState(() {
                    _keyboardActiveWindow = _keyboardActiveWindow == 'Dars.docx'
                        ? 'Hisobot.docx'
                        : 'Dars.docx';
                    _keyboardFeedback = 'Faol oyna: $_keyboardActiveWindow';
                  });
                  _record('alt_tab', required: 3);
                }),
                _actionButton('Enter', () {
                  _firstController.text += '\n';
                  _record('enter', required: 3);
                }),
                _actionButton('Backspace', () {
                  _deleteAtCursor(_firstController, backward: true);
                  _record('backspace', required: 3);
                }),
                _actionButton('Delete', () {
                  _deleteAtCursor(_firstController, backward: false);
                  _record('delete', required: 3);
                }),
                _actionButton('Nusxa', () {
                  final selection = _firstController.selection;
                  if (selection.isValid && !selection.isCollapsed) {
                    final start = selection.start < selection.end
                        ? selection.start
                        : selection.end;
                    final end = selection.start < selection.end
                        ? selection.end
                        : selection.start;
                    _clipboard = _firstController.text.substring(start, end);
                  }
                  _record('copy', required: 3);
                }),
                _actionButton('Qo‘yish', () {
                  if (_clipboard.isNotEmpty) {
                    _insertAtCursor(_firstController, _clipboard);
                  }
                  _record('paste', required: 3);
                }),
              ],
            ),
            Text(
              'Faol oyna: $_keyboardActiveWindow',
              key: const ValueKey('computer_keyboard_active_window'),
              style: AppTypography.ui(fontSize: 12, color: c.ink),
            ),
            Text(
              _keyboardFeedback.isEmpty
                  ? 'Uchta alohida klaviatura amalini bajaring (${_actions.length}/3).'
                  : '$_keyboardFeedback Uchta alohida amal: ${_actions.length}/3.',
              key: const ValueKey('computer_keyboard_feedback'),
              style: AppTypography.ui(fontSize: 12, color: c.slatefine),
            ),
          ],
        );
      case 'windows':
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _label('Virtual oynaning holatini o‘zgartirib ko‘ring.', c),
            Text(
              'Joriy holat: $_windowMode',
              style: AppTypography.ui(
                fontSize: 14,
                fontWeight: FontWeight.w700,
                color: c.brandStrong,
              ),
            ),
            Wrap(
              children:
                  [
                        'Kichraytirish',
                        'Kattalashtirish',
                        'Chapga joylash',
                        'O‘ngga joylash',
                        'Qaytarish',
                      ]
                      .map(
                        (label) => _actionButton(label, () {
                          setState(() => _windowMode = label);
                          _record(label, required: 2);
                        }),
                      )
                      .toList(),
            ),
          ],
        );
      case 'files':
        return _filesUi(c);
      case 'anatomy':
        const parts = ['CPU', 'RAM', 'SSD/HDD', 'Motherboard'];
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _label(
              'Qismlarni tanlab, vazifasini ko‘ring. Kamida uch qismini o‘rganing.',
              c,
            ),
            Wrap(
              children: parts
                  .map(
                    (label) => _actionButton(label, () {
                      setState(() => _selected = label);
                      _record(label, required: parts.length);
                    }),
                  )
                  .toList(),
            ),
            if (_selected.isNotEmpty) _label(_partDescription(_selected), c),
          ],
        );
      case 'spreadsheet':
        final task = activity.task.toLowerCase();
        final chartTask = task.contains('diagram');
        final entryTask =
            task.contains('xarajatlar ro‘yxati') ||
            task.contains('xarajatlar ro\'yxati');
        final rowCount = task.contains('besh') || task.contains('5 ta') ? 5 : 3;
        if (task.contains('o‘rtacha xarajat')) {
          final amounts = _expenseControllers
              .map((controller) => int.tryParse(controller.text.trim()))
              .toList(growable: false);
          final costsReady = amounts.every(
            (amount) => amount != null && amount > 0,
          );
          final total = amounts.whereType<int>().fold<int>(0, (a, b) => a + b);
          final sumFormulaReady = RegExp(
            r'^=(?:SUM|СУММ)\(B2:B6\)$',
            caseSensitive: false,
          ).hasMatch(_firstController.text.trim());
          final averageFormulaReady = RegExp(
            r'^=(?:AVERAGE|СРЗНАЧ)\(B2:B6\)$',
            caseSensitive: false,
          ).hasMatch(_secondController.text.trim());
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _label('Beshta xayoliy xarajatni kiriting (so‘m).', c),
              for (var index = 0; index < _expenseControllers.length; index++)
                _textField(
                  'Xarajat ${index + 1}',
                  _expenseControllers[index],
                  c,
                  onChanged: (_) => setState(() {
                    _sumResult = null;
                    _averageResult = null;
                    _checked.removeAll({
                      'sum_calculated',
                      'average_calculated',
                    });
                  }),
                ),
              _textField(
                'Jami formulasi (masalan, =SUM(B2:B6))',
                _firstController,
                c,
                onChanged: (_) => setState(() {
                  _sumResult = null;
                  _checked.remove('sum_calculated');
                }),
              ),
              AppButton(
                text: 'SUM ni hisoblash',
                onPressed: costsReady && sumFormulaReady
                    ? () {
                        setState(() {
                          _sumResult = total;
                          _checked.add('sum_calculated');
                        });
                        if (_averageResult != null) _finish();
                      }
                    : null,
              ),
              if (_sumResult != null) _label('Jami: $_sumResult so‘m', c),
              _textField(
                'O‘rtacha formulasi (masalan, =AVERAGE(B2:B6))',
                _secondController,
                c,
                onChanged: (_) => setState(() {
                  _averageResult = null;
                  _checked.remove('average_calculated');
                }),
              ),
              AppButton(
                text: 'AVERAGE ni hisoblash',
                onPressed: costsReady && averageFormulaReady
                    ? () {
                        setState(() {
                          _averageResult = total ~/ amounts.length;
                          _checked.add('average_calculated');
                        });
                        if (_sumResult != null) _finish();
                      }
                    : null,
              ),
              if (_averageResult != null)
                _label('O‘rtacha: $_averageResult so‘m', c),
              if (_firstController.text.isNotEmpty && !sumFormulaReady)
                _label(
                  'Jami formulasi =SUM(B2:B6) yoki =СУММ(B2:B6) ko‘rinishida bo‘lsin.',
                  c,
                  size: 12,
                ),
              if (_secondController.text.isNotEmpty && !averageFormulaReady)
                _label(
                  'O‘rtacha formulasi =AVERAGE(B2:B6) yoki =СРЗНАЧ(B2:B6) ko‘rinishida bo‘lsin.',
                  c,
                  size: 12,
                ),
            ],
          );
        }
        if (chartTask) {
          const amounts = <String, int>{
            'Bozor': 45000,
            'Yo‘l': 12000,
            'Kitob': 8000,
          };
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _label('Xayoliy xarajatlar (so‘m). Eng katta summani toping.', c),
              for (final entry in amounts.entries)
                ListTile(
                  dense: true,
                  title: Text(entry.key),
                  trailing: Text(entry.value.toString()),
                ),
              DropdownButtonFormField<String>(
                initialValue: _selected.isEmpty ? null : _selected,
                hint: const Text('Kategoriyani tanlang'),
                items: const [
                  DropdownMenuItem(
                    value: 'Bozor',
                    child: Text('Eng katta: Bozor'),
                  ),
                  DropdownMenuItem(
                    value: 'Yo‘l',
                    child: Text('Eng katta: Yo‘l'),
                  ),
                  DropdownMenuItem(
                    value: 'Kitob',
                    child: Text('Eng katta: Kitob'),
                  ),
                ],
                onChanged: (value) => setState(() => _selected = value ?? ''),
                decoration: const InputDecoration(
                  labelText: 'Eng katta xarajat',
                ),
              ),
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: _checked.contains('filter'),
                onChanged: (value) => setState(() {
                  if (value == true) {
                    _checked.add('filter');
                  } else {
                    _checked.remove('filter');
                  }
                }),
                title: const Text('Bozor kategoriyasini filtrladim'),
              ),
              _textField('Diagramma sarlavhasi', _chartTitleController, c),
              const SizedBox(height: 8),
              AppButton(
                text: 'Ustunli diagramma yaratish',
                onPressed:
                    _selected == 'Bozor' &&
                        _checked.contains('filter') &&
                        _chartTitleController.text.trim().isNotEmpty
                    ? () {
                        setState(() => _saved = true);
                        _finish();
                      }
                    : null,
              ),
              if (_saved) ...[
                Text(
                  _chartTitleController.text,
                  style: AppTypography.ui(
                    fontSize: 14,
                    fontWeight: FontWeight.w800,
                    color: c.ink,
                  ),
                ),
                for (final entry in amounts.entries)
                  Row(
                    children: [
                      SizedBox(
                        width: 52,
                        child: Text(
                          entry.key,
                          style: AppTypography.ui(
                            fontSize: 11,
                            color: c.graphite,
                          ),
                        ),
                      ),
                      Expanded(
                        child: Container(
                          height: 18,
                          width: 180 * entry.value / 45000,
                          decoration: BoxDecoration(
                            color: c.brand,
                            borderRadius: BorderRadius.circular(4),
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      Text(
                        '${entry.value}',
                        style: AppTypography.mono(fontSize: 11, color: c.ink),
                      ),
                    ],
                  ),
              ],
            ],
          );
        }
        if (entryTask) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _label('Uch xarajatni alohida qatorlarda kiriting.', c),
              _textField('Kategoriya', _firstController, c),
              const SizedBox(height: 6),
              _textField('Summa (so‘m)', _secondController, c),
              AppButton(
                text: 'Qator qo‘shish (${_checked.length}/3)',
                onPressed:
                    _firstController.text.trim().isNotEmpty &&
                        int.tryParse(
                              _secondController.text.replaceAll(' ', ''),
                            ) !=
                            null
                    ? () {
                        setState(() {
                          _checked.add(
                            '${_firstController.text.trim()}: ${_secondController.text.trim()} so‘m',
                          );
                          _firstController.clear();
                          _secondController.clear();
                        });
                        if (_checked.length >= 3) _finish();
                      }
                    : null,
              ),
              for (final row in _checked)
                ListTile(dense: true, title: Text(row)),
            ],
          );
        }
        final expenseRows = [
          ('Bozor', 12000),
          ('Yo‘l', 8000),
          ('Kitob', 5000),
          ('Tushlik', 22000),
          ('Daftar', 3000),
        ].take(rowCount).toList();
        final sum = expenseRows.fold<int>(0, (total, row) => total + row.$2);
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _label('Sinov jadvalidagi summalarni formula bilan hisoblang.', c),
            const SizedBox(height: 8),
            for (final entry in expenseRows)
              ListTile(
                dense: true,
                leading: const Icon(Icons.grid_on_rounded),
                title: Text(entry.$1),
                trailing: Text(entry.$2.toString()),
              ),
            DropdownButtonFormField<String>(
              initialValue: _formula,
              items: const [
                DropdownMenuItem(value: 'SUM', child: Text('=SUM(B2:B4)')),
                DropdownMenuItem(
                  value: 'AVERAGE',
                  child: Text('=AVERAGE(B2:B4)'),
                ),
                DropdownMenuItem(value: 'СУММ', child: Text('=СУММ(B2:B4)')),
                DropdownMenuItem(
                  value: 'СРЗНАЧ',
                  child: Text('=СРЗНАЧ(B2:B4)'),
                ),
              ],
              onChanged: (value) => setState(() => _formula = value ?? 'SUM'),
              decoration: const InputDecoration(labelText: 'Formula'),
            ),
            const SizedBox(height: 8),
            AppButton(
              text: 'Hisoblash',
              onPressed: () {
                setState(() => _saved = true);
                _finish();
              },
            ),
            if (_saved)
              Text(
                _formula == 'SUM' || _formula == 'СУММ'
                    ? 'Natija: $sum so‘m'
                    : 'O‘rtacha: ${sum ~/ expenseRows.length} so‘m',
                style: AppTypography.ui(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: c.successText,
                ),
              ),
          ],
        );
      case 'document':
        final documentTask = activity.task.toLowerCase();
        if (documentTask.contains('uch qatorli jadval')) {
          final rows = _secondController.text
              .split('\n')
              .where((line) => line.trim().isNotEmpty)
              .toList(growable: false);
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _textField('Hujjat sarlavhasi', _firstController, c),
              const SizedBox(height: 8),
              _textField(
                'Ikki bo‘lim va uchta jadval qatorini alohida satrlarda yozing',
                _secondController,
                c,
                lines: 5,
              ),
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: _checked.contains('document_heading'),
                onChanged: (value) => setState(() {
                  if (value == true) {
                    _checked.add('document_heading');
                  } else {
                    _checked.remove('document_heading');
                  }
                }),
                title: const Text(
                  'Bo‘lim sarlavhalariga Heading uslubini qo‘llash',
                ),
              ),
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: _checked.contains('document_table'),
                onChanged: (value) => setState(() {
                  if (value == true) {
                    _checked.add('document_table');
                  } else {
                    _checked.remove('document_table');
                  }
                }),
                title: const Text('Uch qatorni jadvalga joylash'),
              ),
              AppButton(
                text: 'Hujjatni ko‘rib saqlash',
                onPressed:
                    _firstController.text.trim().isNotEmpty &&
                        rows.length >= 5 &&
                        _checked.containsAll({
                          'document_heading',
                          'document_table',
                        })
                    ? () {
                        setState(() => _saved = true);
                        _finish();
                      }
                    : null,
              ),
              if (_saved) ...[
                _label(_firstController.text, c),
                for (final row in rows.take(5))
                  ListTile(dense: true, title: Text(row)),
                _label('Hujjat faqat virtual muhitda saqlandi.', c, size: 12),
              ],
            ],
          );
        }
        if (documentTask.contains('pdf ga eksport')) {
          final pageCount = (_secondController.text.length / 500).ceil().clamp(
            1,
            99,
          );
          final canPreview =
              _firstController.text.trim().isNotEmpty &&
              _secondController.text.trim().length > 20 &&
              _secondController.text.length <= 500;
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _textField('Ariza sarlavhasi', _firstController, c),
              const SizedBox(height: 8),
              _textField('Ariza matni', _secondController, c, lines: 3),
              const SizedBox(height: 8),
              AppButton(
                text: 'Chop etishdan oldin ko‘rib chiqish',
                onPressed: canPreview
                    ? () => setState(() => _checked.add('document_preview'))
                    : null,
              ),
              if (_checked.contains('document_preview')) ...[
                _label('Ko‘rib chiqish: $pageCount sahifa', c),
                AppButton(
                  text: 'PDF ga eksport qilish',
                  onPressed: () {
                    setState(() => _saved = true);
                    _finish();
                  },
                ),
              ],
              if (_saved)
                _label(
                  '${_firstController.text}.pdf virtual hujjati saqlandi.',
                  c,
                ),
            ],
          );
        }
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _textField('Hujjat sarlavhasi', _firstController, c),
            const SizedBox(height: 8),
            _textField('Matn', _secondController, c, lines: 3),
            const SizedBox(height: 8),
            DropdownButtonFormField<String>(
              initialValue: _documentFormat,
              decoration: const InputDecoration(labelText: 'Saqlash formati'),
              items: const [
                DropdownMenuItem(value: 'DOCX', child: Text('DOCX')),
                DropdownMenuItem(value: 'ODT', child: Text('ODT')),
              ],
              onChanged: (value) =>
                  setState(() => _documentFormat = value ?? 'DOCX'),
            ),
            const SizedBox(height: 8),
            AppButton(
              text: _saved ? 'Saqlandi' : 'Hujjatni saqlash',
              onPressed:
                  _firstController.text.trim().isNotEmpty &&
                      _secondController.text.trim().length >= 20 &&
                      _documentFormat == 'DOCX'
                  ? () {
                      setState(() => _saved = true);
                      _finish();
                    }
                  : null,
            ),
            if (_saved)
              Text(
                '${_firstController.text}.${_documentFormat.toLowerCase()} virtual hujjati saqlandi.',
                style: AppTypography.ui(fontSize: 12, color: c.successText),
              ),
          ],
        );
      case 'slides':
        final slidePoints = _secondController.text
            .split('\n')
            .where((line) => line.trim().isNotEmpty)
            .toList(growable: false);
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _textField('Taqdimot sarlavhasi', _firstController, c),
            const SizedBox(height: 8),
            _textField(
              'Besh slaydga bittadan asosiy fikrni yangi qatordan yozing',
              _secondController,
              c,
              lines: 5,
            ),
            const SizedBox(height: 8),
            AppButton(
              text: 'Besh slaydli rejani saqlash',
              onPressed:
                  _firstController.text.trim().isNotEmpty &&
                      slidePoints.length == 5
                  ? () {
                      setState(() => _saved = true);
                      _finish();
                    }
                  : null,
            ),
            if (_saved)
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${_firstController.text}.pptx virtual taqdimoti saqlandi.',
                    style: AppTypography.ui(fontSize: 12, color: c.successText),
                  ),
                  for (var index = 0; index < slidePoints.length; index++)
                    _label('Slayd ${index + 1}: ${slidePoints[index]}', c),
                ],
              ),
          ],
        );
      case 'email':
        final emailTask = activity.task.toLowerCase();
        if (emailTask.contains('inbox')) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _label(
                'Virtual Inbox · xat yuboruvchisini va talabni tekshiring.',
                c,
              ),
              RadioListTile<String>(
                contentPadding: EdgeInsets.zero,
                value: 'announcement',
                title: const Text('Maktab e’loni · dars jadvali'),
              ),
              RadioListTile<String>(
                contentPadding: EdgeInsets.zero,
                value: 'phishing',
                title: const Text(
                  'support@example-update.example · parolingizni yuboring',
                ),
              ),
              AppButton(
                text: 'Shubhali xatni Report qilish',
                onPressed: _selected == 'phishing' ? _finish : null,
              ),
            ],
          );
        }
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _label(
              'Qabul qiluvchi: o‘qituvchi@example.edu (uydirma manzil)',
              c,
            ),
            const SizedBox(height: 8),
            _textField('Mavzu', _firstController, c),
            const SizedBox(height: 8),
            _textField('Xabar', _secondController, c, lines: 3),
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              value: _attachment,
              onChanged: (value) =>
                  setState(() => _attachment = value ?? false),
              title: Text(
                emailTask.contains('1 mb')
                    ? 'Hajmi 1 MB dan kichik PDF ni biriktirish'
                    : 'Virtual Matn.docx faylini biriktirish',
              ),
            ),
            if (emailTask.contains('arxivlab')) ...[
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: _checked.contains('archive'),
                onChanged: (value) => setState(() {
                  if (value == true) {
                    _checked.add('archive');
                  } else {
                    _checked.remove('archive');
                  }
                }),
                title: const Text('Eski e’lonni arxivlash'),
              ),
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: _checked.contains('report'),
                onChanged: (value) => setState(() {
                  if (value == true) {
                    _checked.add('report');
                  } else {
                    _checked.remove('report');
                  }
                }),
                title: const Text('Shubhali xatni Report qilish'),
              ),
            ],
            AppButton(
              text: 'Sinov xatini yuborish',
              onPressed:
                  _firstController.text.trim().isNotEmpty &&
                      _secondController.text.trim().isNotEmpty &&
                      _attachment &&
                      (!emailTask.contains('arxivlab') ||
                          _checked.containsAll({'archive', 'report'}))
                  ? _finish
                  : null,
            ),
            if (_completed)
              _label(
                'Xat virtual muhitda yuborildi; haqiqiy manzilga jo‘natilmadi.',
                c,
              ),
          ],
        );
      case 'sharing':
        if (activity.task.toLowerCase().contains('uch guruhdosh')) {
          const recipients = <String, String>{
            'guruhdosh1': 'Tahrir · Editor',
            'guruhdosh2': 'Tahrir · Editor',
            'guruhdosh3': 'Tahrir · Editor',
            'ustoz': 'Izoh · Commenter',
            'internet': 'Yopiq · Restricted',
          };
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _label('Har bir oluvchiga faqat kerakli ruxsatni bering.', c),
              for (final entry in recipients.entries)
                DropdownButtonFormField<String>(
                  key: ValueKey('computer_sharing_${entry.key}'),
                  initialValue:
                      _sharedPermissions[entry.key] ?? 'Yopiq · Restricted',
                  isExpanded: true,
                  decoration: InputDecoration(
                    labelText: entry.key == 'internet'
                        ? 'Qolgan internet foydalanuvchilari'
                        : entry.key == 'ustoz'
                        ? 'Ustoz'
                        : 'Guruhdosh ${entry.key.substring(entry.key.length - 1)}',
                  ),
                  items: const [
                    DropdownMenuItem(
                      value: 'Tahrir · Editor',
                      child: Text('Tahrir · Editor'),
                    ),
                    DropdownMenuItem(
                      value: 'Izoh · Commenter',
                      child: Text('Izoh · Commenter'),
                    ),
                    DropdownMenuItem(
                      value: 'Yopiq · Restricted',
                      child: Text('Yopiq · Restricted'),
                    ),
                  ],
                  onChanged: (value) => setState(
                    () => _sharedPermissions[entry.key] =
                        value ?? 'Yopiq · Restricted',
                  ),
                ),
              const SizedBox(height: 8),
              AppButton(
                text: 'Ruxsatlarni tekshirish',
                onPressed:
                    _sharedPermissions['guruhdosh1'] == 'Tahrir · Editor' &&
                        _sharedPermissions['guruhdosh2'] == 'Tahrir · Editor' &&
                        _sharedPermissions['guruhdosh3'] == 'Tahrir · Editor' &&
                        _sharedPermissions['ustoz'] == 'Izoh · Commenter' &&
                        _sharedPermissions['internet'] == 'Yopiq · Restricted'
                    ? _finish
                    : null,
              ),
            ],
          );
        }
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _label('Misol: Hisobot.docx · ustoz@example.edu', c),
            DropdownButtonFormField<String>(
              initialValue: _permission,
              items: const [
                DropdownMenuItem(
                  value: 'Viewer',
                  child: Text('Ko‘ruvchi · Viewer · Читатель'),
                ),
                DropdownMenuItem(
                  value: 'Editor',
                  child: Text('Tahrirlovchi · Editor · Редактор'),
                ),
              ],
              onChanged: (value) =>
                  setState(() => _permission = value ?? 'Viewer'),
              decoration: const InputDecoration(labelText: 'Ruxsat'),
            ),
            const SizedBox(height: 8),
            AppButton(
              text: 'Ruxsat bilan ulashish',
              onPressed: _permission == 'Viewer' ? _finish : null,
            ),
            if (_completed)
              _label('Ulashish faqat sinov muhitida bajarildi.', c),
          ],
        );
      case 'phishing':
        final phishingTask = activity.task.toLowerCase();
        if (phishingTask.contains('stipendiya')) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: c.subtle,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Text(
                  '“Toshkent stipendiyasi: sovrinni olish uchun parolingizni kiriting.”',
                ),
              ),
              const SizedBox(height: 8),
              AppButton(
                text: _verifiedOfficial
                    ? 'Rasmiy manbada tekshirildi'
                    : 'Stipendiya tashkilotining rasmiy saytini mustaqil ochib tekshirish',
                onPressed: _verifiedOfficial
                    ? null
                    : () => setState(() => _verifiedOfficial = true),
                variant: AppButtonVariant.outline,
              ),
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: _checked.contains('report'),
                onChanged: _verifiedOfficial
                    ? (value) => setState(() {
                        if (value == true) {
                          _checked.add('report');
                        } else {
                          _checked.remove('report');
                        }
                      })
                    : null,
                title: const Text('Simulyatsiyada Report amalini tanlash'),
              ),
              AppButton(
                text: 'Shubhali xabarni xabar qilish',
                onPressed: _verifiedOfficial && _checked.contains('report')
                    ? _finish
                    : null,
              ),
            ],
          );
        }
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: c.subtle,
                borderRadius: BorderRadius.circular(12),
              ),
              child: const Text(
                'Yuboruvchi: support@account-update.example\n\nAKKAUNTINGIZ BUGUN YOPILADI. Parolingizni kiriting: https://account-update.example/verify',
              ),
            ),
            const SizedBox(height: 8),
            for (final clue in const [
              'Yuboruvchi manzili shubhali',
              'Shoshilinch bosim bor',
              'Havola notanish domenga olib boradi',
            ])
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: _checked.contains(clue),
                onChanged: (value) => setState(() {
                  if (value == true) {
                    _checked.add(clue);
                  } else {
                    _checked.remove(clue);
                  }
                }),
                title: Text(clue),
              ),
            AppButton(
              text: 'Belgilarni tekshirish (${_checked.length}/3)',
              onPressed: _checked.length == 3 ? _finish : null,
            ),
          ],
        );
      case 'security':
        final securityTask = activity.task.toLowerCase();
        if (securityTask.contains('kontaktlar') ||
            securityTask.contains('joylashuv')) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _label(
                'Rasm tahrirlash uchun qaysi ruxsatlar vazifaga kerak?',
                c,
              ),
              RadioListTile<String>(
                contentPadding: EdgeInsets.zero,
                value: 'photos',
                title: const Text('Faqat kerakli rasmlarga ruxsat'),
              ),
              RadioListTile<String>(
                contentPadding: EdgeInsets.zero,
                value: 'contacts',
                title: const Text(
                  'Kontaktlar va joylashuvni ham ruxsat qilish',
                ),
              ),
              AppButton(
                text: 'Ruxsatni tekshirish',
                onPressed: _selected == 'photos' ? _finish : null,
              ),
            ],
          );
        }
        if (securityTask.contains('tashqi disk')) {
          const items = [
            'Muhim dars faylini ruxsatli tashqi diskka nusxalash',
            'Windows Security holatini ko‘rish',
            'Windows Update holatini ko‘rish',
          ];
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final item in items)
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  value: _checked.contains(item),
                  onChanged: (value) => setState(() {
                    if (value == true) {
                      _checked.add(item);
                    } else {
                      _checked.remove(item);
                    }
                  }),
                  title: Text(item),
                ),
              AppButton(
                text: 'Xavfsiz amallarni tekshirish',
                onPressed: _checked.length == items.length ? _finish : null,
              ),
            ],
          );
        }
        if (securityTask.contains('31-dekabrgacha')) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _label(
                'AI xabaridagi muddatni rasmiy tashkilot sahifasidan tekshiring; pasport nusxasini chatga bermang.',
                c,
              ),
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: _verifiedOfficial,
                onChanged: (value) =>
                    setState(() => _verifiedOfficial = value ?? false),
                title: const Text('Muddatni rasmiy saytda mustaqil tekshirdim'),
              ),
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: _checked.contains('privacy'),
                onChanged: (value) => setState(() {
                  if (value == true) {
                    _checked.add('privacy');
                  } else {
                    _checked.remove('privacy');
                  }
                }),
                title: const Text('Pasport tasvirini chatga yubormayman'),
              ),
              AppButton(
                text: 'Qarorni tekshirish',
                onPressed: _verifiedOfficial && _checked.contains('privacy')
                    ? _finish
                    : null,
              ),
            ],
          );
        }
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _label(
              'Haqiqiy parolingizni kiritmang. Xavfsizroq misolni belgilang.',
              c,
            ),
            const SizedBox(height: 8),
            RadioListTile<String>(
              contentPadding: EdgeInsets.zero,
              value: 'kitob123',
              title: const Text('kitob123'),
            ),
            RadioListTile<String>(
              contentPadding: EdgeInsets.zero,
              value: 'Tong yomg‘iri · 4 daftar · 2 yo‘l',
              title: const Text('Tong yomg‘iri · 4 daftar · 2 yo‘l'),
            ),
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              value: _strongPasswordExample,
              onChanged: (value) =>
                  setState(() => _strongPasswordExample = value ?? false),
              title: const Text('Uydirma misolda MFA yoqilgan deb hisoblang'),
            ),
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              value: _checked.contains('reject_login'),
              onChanged: (value) => setState(() {
                if (value == true) {
                  _checked.add('reject_login');
                } else {
                  _checked.remove('reject_login');
                }
              }),
              title: const Text('Kutilmagan begona tasdiq so‘rovini rad etish'),
            ),
            AppButton(
              text: 'Tekshirish',
              onPressed:
                  _selected.contains('Tong') &&
                      _strongPasswordExample &&
                      _checked.contains('reject_login')
                  ? _finish
                  : null,
            ),
          ],
        );
      case 'troubleshooting':
        final task = activity.task.toLowerCase();
        if (task.contains('router simlarini')) {
          const decisions = <_ScenarioDecision>[
            (
              id: 'network_scope',
              prompt:
                  'Wi-Fi ulangan, ammo barcha qurilmalarda saytlar ochilmaydi. Avval nima qilasiz?',
              answer: 'status',
              feedback:
                  'Routerdagi Internet/WAN holati va provayderdagi uzilishni tekshiring.',
              choices: {
                'status': 'Router Internet chirog‘i va provayderdagi holat',
                'unplug': 'Kabel va simlarni bittalab uzish',
                'reset': 'Router sozlamasini darhol zavod holatiga qaytarish',
              },
            ),
          ];
          return _decisionForm(
            c,
            title: 'Muammoni Wi-Fi va internet xizmati o‘rtasida ajrating.',
            submitLabel: 'Xavfsiz qadamni tekshirish',
            decisions: decisions,
          );
        }
        if (task.contains('brauzer javob bermayapti')) {
          const decisions = <_ScenarioDecision>[
            (
              id: 'browser_wait',
              prompt:
                  'Boshqa ilovalar ishlayapti, brauzer formasida saqlanmagan matn bor. Avval nima qilasiz?',
              answer: 'wait',
              feedback:
                  'Biroz kuting; brauzer tiklansa matnni nusxalang yoki yuboring.',
              choices: {
                'wait': 'Kutib, tiklansa matnni saqlash',
                'end': 'Task Manager orqali darhol majburan yopish',
                'restart': 'Kompyuterni darhol qayta yoqish',
              },
            ),
            (
              id: 'browser_loss',
              prompt:
                  'Brauzer uzoq kutgandan keyin ham tiklanmasa, nimani yodda tutasiz?',
              answer: 'loss',
              feedback:
                  'Majburan yopish saqlanmagan formadagi matnni yo‘qotishi mumkin.',
              choices: {
                'loss':
                    'Matn yo‘qolishi mumkin; boshqa ishlayotgan hujjatni saqlang',
                'safe': 'Majburan yopish barcha matnni albatta saqlaydi',
              },
            ),
          ];
          return _decisionForm(
            c,
            title: 'Brauzerda saqlanmagan ma’lumotni asrang.',
            submitLabel: 'Xavfsiz qarorni tekshirish',
            decisions: decisions,
          );
        }
        if (task.contains('muharriri 30 soniyadan')) {
          const decisions = <_ScenarioDecision>[
            (
              id: 'editor_wait',
              prompt:
                  'Hujjat muharriri javob bermayapti, boshqa ilovalar ishlaydi. Birinchi qadam?',
              answer: 'wait',
              feedback:
                  'Biroz kuting va holatini kuzating; qayta-qayta bosish vaziyatni og‘irlashtirishi mumkin.',
              choices: {
                'wait': 'Kutib, holatini kuzatish',
                'power': 'Kompyuterni majburan o‘chirish',
                'click': 'Tugmalarni tez-tez bosish',
              },
            ),
            (
              id: 'editor_save',
              prompt: 'Muharrir tiklansa, keyin nima qilasiz?',
              answer: 'save',
              feedback:
                  'Hujjatni darhol saqlang va tiklangan nusxani tekshiring.',
              choices: {
                'save': 'Faylni saqlab, tiklangan nusxani tekshirish',
                'close': 'Saqlamasdan oynani yopish',
              },
            ),
          ];
          return _decisionForm(
            c,
            title: 'Saqlanmagan hujjatni yo‘qotmaslik uchun shoshilmang.',
            submitLabel: 'Xavfsiz amallarni tekshirish',
            decisions: decisions,
          );
        }
        if (task.contains('bluetooth')) {
          const decisions = <_ScenarioDecision>[
            (
              id: 'sound_output',
              prompt:
                  'Video ovozi Bluetooth quloqchinga chiqsin. Qaysi sozlamani ochasiz?',
              answer: 'output',
              feedback:
                  'Sound output qurilmasida Bluetooth quloqchinni tanlang.',
              choices: {
                'output': 'Sound output device / Устройство вывода',
                'input': 'Microphone input / Устройство ввода',
                'wifi': 'Wi-Fi tarmog‘i',
              },
            ),
          ];
          return _decisionForm(
            c,
            title: 'Ovoz kirishini va chiqishini farqlang.',
            submitLabel: 'Chiqish qurilmasini tekshirish',
            decisions: decisions,
          );
        }
        if (task.contains('diskda joy kam')) {
          const decisions = <_ScenarioDecision>[
            (
              id: 'update_wait',
              prompt: 'Windows Update 60% da davom etyapti. Nima qilasiz?',
              answer: 'wait',
              feedback: 'Yangilanish tugaguncha quvvatni uzmang va kuting.',
              choices: {
                'wait': 'Quvvatni ulangan holda kutish',
                'force': 'Kompyuterni o‘chirib yuborish',
              },
            ),
            (
              id: 'disk_storage',
              prompt: 'Diskda joy kam. Qaysi yo‘l xavfsizroq?',
              answer: 'storage',
              feedback:
                  'Storage sozlamasida vaqtinchalik fayllarni ko‘ring; shaxsiy fayllarni tekshirmasdan o‘chirmang.',
              choices: {
                'storage': 'Settings > System > Storage bo‘limini ko‘rish',
                'delete': 'Downloads papkasini butunlay o‘chirish',
              },
            ),
            (
              id: 'printer_offline',
              prompt:
                  'Yangilanish tugagach printer Offline ko‘rinsa, avval nima tekshirasiz?',
              answer: 'printer',
              feedback:
                  'Printerning quvvati, aloqa kabeli yoki Wi-Fi va chop etish navbatini tekshiring.',
              choices: {
                'printer': 'Quvvat, ulanish va chop etish navbati',
                'reinstall': 'Tasodifiy saytdan driver yuklab olish',
              },
            ),
          ];
          return _decisionForm(
            c,
            title:
                'Disk, yangilanish va printer muammolarini xavfsiz ajrating.',
            submitLabel: 'Uchala qadamni tekshirish',
            decisions: decisions,
          );
        }
        const items = [
          'Monitor quvvatini tekshirish',
          'Kabel ulanishini ko‘rish',
          'Tizim bloki yoniqligini tekshirish',
          'Tasvir manbasini tekshirish',
        ];
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _label(
              'Monitor yondi, tasvir yo‘q. Oddiy xavfsiz tekshiruvlardan boshlang.',
              c,
            ),
            const SizedBox(height: 8),
            for (final item in items)
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: _checked.contains(item),
                onChanged: (value) => setState(() {
                  if (value == true) {
                    _checked.add(item);
                  } else {
                    _checked.remove(item);
                  }
                }),
                title: Text(item),
              ),
            AppButton(
              text: 'Tekshiruvni yakunlash',
              onPressed: _checked.length >= 3 ? _finish : null,
            ),
          ],
        );
      case 'browser':
        final browserTask = activity.task.toLowerCase();
        if (browserTask.contains('bir tabda')) {
          const choices = {
            'school': 'Maktab sayti',
            'dictionary': 'Lug‘at',
            'close': 'Barcha tablarni yopish',
          };
          const decisions = <_ScenarioDecision>[
            (
              id: 'tab_school',
              prompt: 'Birinchi tabda nimani ochasiz?',
              answer: 'school',
              feedback: 'Maktab sayti birinchi tabda ochiq qoladi.',
              choices: choices,
            ),
            (
              id: 'tab_dictionary',
              prompt: 'Ikkinchi tabda nimani ochasiz?',
              answer: 'dictionary',
              feedback: 'Lug‘atni ikkinchi tabda oching.',
              choices: choices,
            ),
            (
              id: 'tab_return',
              prompt: 'Darsga qaytish uchun qaysi tabni tanlaysiz?',
              answer: 'school',
              feedback: 'Maktab sayti turgan birinchi tabga qayting.',
              choices: choices,
            ),
            (
              id: 'browser_sign_out',
              prompt: 'Umumiy kompyuterda ish tugagach nima qilasiz?',
              answer: 'signout',
              feedback:
                  'Umumiy qurilmada saytdan yoki hisobdan xavfsiz chiqing.',
              choices: {
                'signout': 'Hisobdan chiqish',
                'minimize': 'Faqat oynani kichraytirish',
                'leave': 'Hisobni ochiq qoldirish',
              },
            ),
          ];
          return _decisionForm(
            c,
            title:
                'Ikki tab orasida o‘ting va umumiy kompyuterda xavfsiz chiqing.',
            submitLabel: 'Brauzer ishini tekshirish',
            decisions: decisions,
          );
        }
        if (browserTask.contains('mybank.uz')) {
          const decisions = <_ScenarioDecision>[
            (
              id: 'url_unverified',
              prompt: 'Qaysi manzilning rasmiyligi tasdiqlanmagan?',
              answer: 'lookalike',
              feedback:
                  'O‘xshash nomli domenni avtomatik ishonchli deb bo‘lmaydi.',
              choices: {
                'bank': 'mybank.uz',
                'lookalike': 'mybank-login-help.example',
                'both': 'Sarlavha o‘xshash bo‘lsa ikkalasi ham ishonchli',
              },
            ),
            (
              id: 'url_verify',
              prompt: 'Bankka kirishdan oldin qaysi yo‘l bilan tekshirasiz?',
              answer: 'official',
              feedback:
                  'Bankning manzilini rasmiy hujjat, ilova yoki avval saqlangan ishonchli manzildan tekshiring.',
              choices: {
                'official': 'Rasmiy manzildan mustaqil tasdiqlash',
                'link': 'Xabardagi havolani ochish',
                'name': 'Faqat sahifa sarlavhasiga ishonish',
              },
            ),
          ];
          return _decisionForm(
            c,
            title: 'Domenni ko‘rib, manzilni alohida tasdiqlang.',
            submitLabel: 'Manzilni tekshirish',
            decisions: decisions,
          );
        }
        if (browserTask.contains('pdf topshiriq')) {
          const decisions = <_ScenarioDecision>[
            (
              id: 'file_download',
              prompt: 'Rasmiy portalda PDF ni qanday olasiz?',
              answer: 'download',
              feedback: 'Download faylni saytdan qurilmaga oladi.',
              choices: {
                'download': 'Portal > Qurilma / Download',
                'upload': 'Qurilma > Portal / Upload',
                'public': 'Noma’lum ommaviy havolani ochish',
              },
            ),
            (
              id: 'file_upload',
              prompt: 'Javobni yuborishdan oldin nimani tasdiqlaysiz?',
              answer: 'course',
              feedback:
                  'Upload qurilmadan portalga yuboradi; fayl nomi va kursni tekshiring.',
              choices: {
                'course': 'To‘g‘ri kurs va fayl nomi',
                'public': 'Faylni hamma uchun ochiq ulashish',
                'password': 'Parolni fayl yonida yuborish',
              },
            ),
          ];
          return _decisionForm(
            c,
            title: 'Yuklab olish va portalga yuborish yo‘nalishini farqlang.',
            submitLabel: 'Fayl yo‘nalishini tekshirish',
            decisions: decisions,
          );
        }
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _textField('URL manzili', _firstController, c),
            const SizedBox(height: 8),
            AppButton(
              text: 'Manzilni tekshirish',
              onPressed: () {
                final host =
                    Uri.tryParse(
                      _firstController.text.trim(),
                    )?.host.toLowerCase() ??
                    '';
                if (host == 'support.microsoft.com' ||
                    host == 'learn.microsoft.com' ||
                    host == 'support.google.com' ||
                    host == 'support.mozilla.org') {
                  _finish();
                }
              },
            ),
            _label(
              'Sinov brauzeri internetga ulanmaydi va hech narsa yuklab olmaydi.',
              c,
              size: 12,
            ),
          ],
        );
      case 'search':
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _textField('Qidiruv so‘rovi', _firstController, c),
            const SizedBox(height: 8),
            for (final result in const [
              ('Windows hujjatlari', 'support.microsoft.com'),
              ('Windows qo‘llanmasi', 'learn.microsoft.com'),
              ('Bepul yordamchi yuklab oling', 'unknown.example'),
            ])
              RadioListTile<String>(
                contentPadding: EdgeInsets.zero,
                value: result.$2,
                title: Text(result.$1),
                subtitle: Text(result.$2),
              ),
            AppButton(
              text: 'Manbani baholash',
              onPressed:
                  (_selected == 'support.microsoft.com' ||
                          _selected == 'learn.microsoft.com') &&
                      _firstController.text.trim().isNotEmpty
                  ? _finish
                  : null,
            ),
          ],
        );
      case 'apps':
        final appTask = activity.task.toLowerCase();
        if (appTask.contains('ariza tayyorlash')) {
          const decisions = <_ScenarioDecision>[
            (
              id: 'app_writer',
              prompt: 'Maktabga ariza yozish',
              answer: 'writer',
              feedback:
                  'Matn muharriri hujjat yozish va tahrirlash uchun ishlatiladi.',
              choices: {
                'writer': 'Matn muharriri',
                'spreadsheet': 'Elektron jadval',
                'browser': 'Veb-brauzer',
              },
            ),
            (
              id: 'app_budget',
              prompt: 'Uy xarajatini hisoblash',
              answer: 'spreadsheet',
              feedback: 'Elektron jadval sonlarni hisoblashga yordam beradi.',
              choices: {
                'writer': 'Matn muharriri',
                'spreadsheet': 'Elektron jadval',
                'browser': 'Veb-brauzer',
              },
            ),
            (
              id: 'app_search',
              prompt: 'Saytdan ma’lumot qidirish',
              answer: 'browser',
              feedback: 'Brauzer veb-sahifalarni ochadi.',
              choices: {
                'writer': 'Matn muharriri',
                'spreadsheet': 'Elektron jadval',
                'browser': 'Veb-brauzer',
              },
            ),
          ];
          return _decisionForm(
            c,
            title: 'Har bir vazifaga mos ilovani tanlang.',
            submitLabel: 'Tanlovlarni tekshirish',
            decisions: decisions,
          );
        }
        if (appTask.contains('store ilovasini yangilash')) {
          const choices = {
            'store': 'Microsoft Store > Library / Kutubxona',
            'windows': 'Settings > Windows Update',
            'apps': 'Settings > Apps > Installed apps',
          };
          const decisions = <_ScenarioDecision>[
            (
              id: 'update_store',
              prompt: 'Microsoft Store ilovasini yangilash',
              answer: 'store',
              feedback: 'Store ilovalari Microsoft Store ichidan yangilanadi.',
              choices: choices,
            ),
            (
              id: 'update_windows',
              prompt: 'Windows tizimini yangilash',
              answer: 'windows',
              feedback: 'Tizim yangilanishlarini Windows Update boshqaradi.',
              choices: choices,
            ),
            (
              id: 'remove_app',
              prompt: 'Keraksiz o‘yinni olib tashlash',
              answer: 'apps',
              feedback:
                  'O‘rnatilgan ilovalarni Settings > Apps bo‘limida boshqarasiz.',
              choices: choices,
            ),
          ];
          return _decisionForm(
            c,
            title: 'Vazifaga mos Windows yo‘lini tanlang.',
            submitLabel: 'Yo‘llarni tekshirish',
            decisions: decisions,
          );
        }
        if (appTask.contains('suratga oling')) {
          const decisions = <_ScenarioDecision>[
            (
              id: 'screenshot_area',
              prompt: 'Xatolik oynasidan qaysi qismini suratga olasiz?',
              answer: 'area',
              feedback:
                  'Yordam uchun kerakli xato qismini oling, shaxsiy ma’lumotni berkitib qo‘ying.',
              choices: {
                'area': 'Faqat kerakli xato qismi',
                'desktop': 'Butun ish stoli va boshqa oynalar',
                'password': 'Parol yozilgan joy',
              },
            ),
            (
              id: 'screenshot_share',
              prompt: 'Rasmni qayerga joylaysiz?',
              answer: 'document',
              feedback:
                  'Kerakli xato qismini izohli yordam hujjatiga qo‘shing.',
              choices: {
                'document': 'Yordam so‘raladigan hujjat',
                'public': 'Ochiq ommaviy sahifa',
                'password': 'Parol bilan birga yuboriladigan xat',
              },
            ),
            (
              id: 'print_preview',
              prompt:
                  'Ikki sahifali hujjatni chop etishdan oldin qayerda ko‘rasiz?',
              answer: 'preview',
              feedback:
                  'Print preview sahifalarning joylashuvini oldindan ko‘rsatadi.',
              choices: {
                'preview': 'Print preview / Предварительный просмотр',
                'send': 'Darhol printerga yuborish',
                'screenshot': 'Faqat skrinshotni ochish',
              },
            ),
          ];
          return _decisionForm(
            c,
            title: 'Skrinshot va chop etishdan oldin maxfiylikni tekshiring.',
            submitLabel: 'Amallarni tekshirish',
            decisions: decisions,
          );
        }
        if (appTask.contains('free-download')) {
          const decisions = <_ScenarioDecision>[
            (
              id: 'install_store',
              prompt: 'Microsoft Store ilovasi',
              answer: 'trusted',
              feedback:
                  'Rasmiy do‘kon ishonchli tarqatish manbalaridan biridir.',
              choices: {
                'trusted': 'Ishonchli manba',
                'verify': 'Manzil va nashriyotchini tekshirish',
                'avoid': 'Yuklab olishdan qochish',
              },
            ),
            (
              id: 'install_vendor',
              prompt: 'Ishlab chiqaruvchining rasmiy sayti',
              answer: 'verify',
              feedback: 'Domen va nashriyotchini tekshirib keyin foydalaning.',
              choices: {
                'trusted': 'Hech tekshirmay yuklab olish',
                'verify': 'Domenni tekshirib keyin foydalanish',
                'avoid': 'Har doim bloklash',
              },
            ),
            (
              id: 'install_mirror',
              prompt: 'Noma’lum free-download sayti',
              answer: 'avoid',
              feedback:
                  'Noma’lum tarqatuvchi o‘zgartirilgan yoki zararli o‘rnatgich berishi mumkin.',
              choices: {
                'trusted': 'Ishonchli deb qabul qilish',
                'verify': 'Parol so‘rasa davom etish',
                'avoid': 'Yuklab olmaslik',
              },
            ),
          ];
          return _decisionForm(
            c,
            title: 'Yuklab olish takliflarini xavfsizligiga qarab baholang.',
            submitLabel: 'Manbalarni tekshirish',
            decisions: decisions,
          );
        }
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _label(
              'Misol dastur: LibreOffice. Dastur o‘rnatmaymiz, faqat manbani tekshiramiz.',
              c,
            ),
            const SizedBox(height: 8),
            RadioListTile<String>(
              contentPadding: EdgeInsets.zero,
              value: 'libreoffice.org',
              title: const Text('libreoffice.org · rasmiy sayt'),
            ),
            RadioListTile<String>(
              contentPadding: EdgeInsets.zero,
              value: 'unknown.example',
              title: const Text('free-office-download.example · noma’lum'),
            ),
            AppButton(
              text: 'Manbani tekshirish',
              onPressed: _appSource == 'libreoffice.org' ? _finish : null,
            ),
            if (_completed) _label('Haqiqiy dastur o‘rnatilmadi.', c, size: 12),
          ],
        );
      case 'capstone':
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _label('Loyihani bosqichma-bosqich virtual muhitda bajaring.', c),
            for (var i = 0; i < _capstone.length; i++)
              ListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                leading: CircleAvatar(
                  radius: 14,
                  child: Text(
                    _checked.contains('capstone_$i') ? '✓' : '${i + 1}',
                  ),
                ),
                title: Text(
                  _capstone[i],
                  style: AppTypography.ui(fontSize: 12.5, color: c.ink),
                ),
                trailing: _checked.contains('capstone_$i')
                    ? Icon(Icons.check_circle_rounded, color: c.successText)
                    : (i == 0 || _checked.contains('capstone_${i - 1}'))
                    ? IconButton(
                        tooltip: 'Bajarish',
                        onPressed: () {
                          setState(() => _checked.add('capstone_$i'));
                          if (_checked.length >= _capstone.length) _finish();
                        },
                        icon: const Icon(Icons.play_arrow_rounded),
                      )
                    : const Icon(Icons.lock_outline_rounded),
              ),
          ],
        );
      case 'orientation':
        final task = widget.activity.task.toLowerCase();
        if (task.contains('guruhlang')) {
          if (task.contains('mikrofon')) {
            const decisions = <_ScenarioDecision>[
              (
                id: 'device_keyboard',
                prompt: 'Klaviatura',
                answer: 'input',
                feedback: 'Klaviatura matn va buyruqlarni kiritadi.',
                choices: {
                  'input': 'Kiritish',
                  'output': 'Chiqarish',
                  'both': 'Ikkalasi',
                },
              ),
              (
                id: 'device_microphone',
                prompt: 'Mikrofon',
                answer: 'input',
                feedback: 'Mikrofon ovozni kompyuterga kiritadi.',
                choices: {
                  'input': 'Kiritish',
                  'output': 'Chiqarish',
                  'both': 'Ikkalasi',
                },
              ),
              (
                id: 'device_monitor',
                prompt: 'Monitor',
                answer: 'output',
                feedback: 'Monitor tasvirni chiqaradi.',
                choices: {
                  'input': 'Kiritish',
                  'output': 'Chiqarish',
                  'both': 'Ikkalasi',
                },
              ),
              (
                id: 'device_printer',
                prompt: 'Printer',
                answer: 'output',
                feedback: 'Printer ma’lumotni qog‘ozga chiqaradi.',
                choices: {
                  'input': 'Kiritish',
                  'output': 'Chiqarish',
                  'both': 'Ikkalasi',
                },
              ),
              (
                id: 'device_speaker',
                prompt: 'Karnay',
                answer: 'output',
                feedback: 'Karnay tovushni chiqaradi.',
                choices: {
                  'input': 'Kiritish',
                  'output': 'Chiqarish',
                  'both': 'Ikkalasi',
                },
              ),
              (
                id: 'device_touchscreen',
                prompt: 'Sensorli ekran',
                answer: 'both',
                feedback:
                    'Sensorli ekran teginishni qabul qiladi va tasvirni ko‘rsatadi.',
                choices: {
                  'input': 'Kiritish',
                  'output': 'Chiqarish',
                  'both': 'Ikkalasi',
                },
              ),
            ];
            return _decisionForm(
              c,
              title:
                  'Har bir qurilma axborotni kiritadimi, chiqaradimi yoki ikkalasini bajaradimi?',
              submitLabel: 'Guruhlarni tekshirish',
              decisions: decisions,
            );
          }
          const decisions = <_ScenarioDecision>[
            (
              id: 'part_keyboard',
              prompt: 'Klaviatura',
              answer: 'hardware',
              feedback: 'Klaviatura ushlab ishlatiladigan jismoniy qurilma.',
              choices: {
                'hardware': 'Hardware · qurilma',
                'software': 'Software · dastur',
              },
            ),
            (
              id: 'part_windows',
              prompt: 'Windows',
              answer: 'software',
              feedback: 'Windows operatsion tizim dasturidir.',
              choices: {
                'hardware': 'Hardware · qurilma',
                'software': 'Software · dastur',
              },
            ),
            (
              id: 'part_editor',
              prompt: 'Matn muharriri',
              answer: 'software',
              feedback: 'Matn muharriri hujjat yaratadigan dastur.',
              choices: {
                'hardware': 'Hardware · qurilma',
                'software': 'Software · dastur',
              },
            ),
            (
              id: 'part_monitor',
              prompt: 'Monitor',
              answer: 'hardware',
              feedback: 'Monitor jismoniy chiqarish qurilmasi.',
              choices: {
                'hardware': 'Hardware · qurilma',
                'software': 'Software · dastur',
              },
            ),
            (
              id: 'part_calculator',
              prompt: 'Kalkulyator ilovasi',
              answer: 'software',
              feedback: 'Kalkulyator ilovasi hisoblaydigan dastur.',
              choices: {
                'hardware': 'Hardware · qurilma',
                'software': 'Software · dastur',
              },
            ),
          ];
          return _decisionForm(
            c,
            title:
                'Buyumlarni jismoniy qurilma yoki dastur sifatida tasniflang.',
            submitLabel: 'Javoblarni tekshirish',
            decisions: decisions,
          );
        }
        if (task.contains('haftada uch joyda') || task.contains('noutbuk')) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _label(
                'O‘quvchi haftada uch joyda onlayn darsga qatnashadi. Qaysi qurilma mos?',
                c,
              ),
              RadioListTile<String>(
                contentPadding: EdgeInsets.zero,
                value: 'stol',
                title: const Text('Stol kompyuteri'),
              ),
              RadioListTile<String>(
                contentPadding: EdgeInsets.zero,
                value: 'noutbuk',
                title: const Text('Noutbuk · ko‘chirish qulay · batareyali'),
              ),
              AppButton(
                text: 'Mos qurilmani tekshirish',
                onPressed: _selected == 'noutbuk' ? _finish : null,
              ),
            ],
          );
        }
        if (task.contains('suyuqlik')) {
          const correct = 'Suyuqlikni uzoqlashtirish → saqlash → Shut down';
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _label(
                'Kompyuter yaqinida suyuqlik bor, ish ham ochiq. Xavfsiz tartibni tanlang.',
                c,
              ),
              for (final choice in const [
                correct,
                'Tokni uzish → suvni artish → saqlash',
                'Klaviaturaga matn yozishda davom etish',
              ])
                RadioListTile<String>(
                  contentPadding: EdgeInsets.zero,
                  value: choice,
                  title: Text(choice),
                ),
              AppButton(
                text: 'Tartibni tekshirish',
                onPressed: _selected == correct ? _finish : null,
              ),
            ],
          );
        }
        const options = [
          'Dastur ochish → matn yozish → faylni saqlash',
          'Avval o‘chirish → keyin fayl yaratish',
          'Monitor — bu hujjat saqlaydigan dastur',
        ];
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _label('Topshiriq uchun to‘g‘ri ish tartibini tanlang.', c),
            for (final option in options)
              RadioListTile<String>(
                contentPadding: EdgeInsets.zero,
                value: option,
                title: Text(option),
              ),
            AppButton(
              text: 'Tartibni tekshirish',
              onPressed: _selected == options.first ? _finish : null,
            ),
          ],
        );
      default:
        return _label('Ushbu mashq turi uchun amal qo‘llanmagan.', c);
    }
  }

  String _partDescription(String part) => switch (part) {
    'CPU' => 'Buyruqlarni hisoblab, dastur ishini bajaradi.',
    'RAM' => 'Ochiq dasturlar foydalanadigan vaqtinchalik xotira.',
    'SSD/HDD' =>
      'Fayl va dasturlarni uzoq muddat saqlaydi; SSD flesh xotira, HDD magnit diskdan foydalanadi.',
    'Motherboard' =>
      'Asosiy qismlar va ularning ulanishlarini bir-biriga bog‘laydi.',
    'Monitor' => 'Tasvir va matnni ekranda ko‘rsatadi.',
    'Klaviatura' => 'Harf va buyruqlarni kompyuterga kiritadi.',
    'Sichqoncha' =>
      'Ko‘rsatkichni siljitish va buyruq berish uchun ishlatiladi.',
    _ => 'Ushbu qismning vazifasi darsda ko‘rsatilmagan.',
  };

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final activity = widget.activity;
    return Card(
      key: const Key('computer_literacy_activity'),
      color: c.subtle,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: c.hairline),
      ),
      child: SingleChildScrollView(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Icon(Icons.touch_app_rounded),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'Amaliy simulyatsiya',
                      style: AppTypography.ui(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        color: c.ink,
                      ),
                    ),
                  ),
                  if (_completed)
                    Icon(
                      Icons.check_circle_rounded,
                      color: c.successText,
                      size: 20,
                    ),
                ],
              ),
              const SizedBox(height: 7),
              Text(
                activity.goal,
                style: AppTypography.ui(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: c.brandStrong,
                  height: 1.35,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Vazifa: ${activity.task}',
                style: AppTypography.ui(
                  fontSize: 12.5,
                  color: c.ink,
                  height: 1.4,
                ),
              ),
              const SizedBox(height: 8),
              for (var i = 0; i < activity.instructions.length; i++)
                Text(
                  '${i + 1}. ${activity.instructions[i]}',
                  style: AppTypography.ui(
                    fontSize: 12,
                    color: c.slatefine,
                    height: 1.4,
                  ),
                ),
              const SizedBox(height: 10),
              RadioGroup<String>(
                groupValue: activity.kind == 'apps' ? _appSource : _selected,
                onChanged: (value) => setState(() {
                  if (activity.kind == 'apps') {
                    _appSource = value ?? '';
                  } else {
                    _selected = value ?? '';
                  }
                }),
                child: _body(c),
              ),
              const SizedBox(height: 10),
              AppButton(
                text: 'Mashqni qayta boshlash',
                variant: AppButtonVariant.outline,
                onPressed: _reset,
              ),
              if (_completed) ...[
                const SizedBox(height: 8),
                Semantics(
                  liveRegion: true,
                  child: Text(
                    'Mashq bajarildi.',
                    style: AppTypography.ui(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: c.successText,
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
