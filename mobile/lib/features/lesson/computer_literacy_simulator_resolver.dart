import '../../core/l10n/uzbek_alphabet.dart';
import '../../domain/entities/lesson.dart';

/// Explicit simulator variant identifiers bound to canonical `lessonId`s
/// so simulator dispatch never breaks when learner-facing Uzbek/Russian copy
/// is edited or translated.
enum ComputerSimulatorVariant {
  orientationWorkflow,
  orientationSafety,
  orientationDeviceChoice,
  orientationInputOutputGrouping,
  orientationHardwareSoftwareGrouping,
  anatomy,
  mouse,
  keyboardBasics,
  keyboardShortcuts,
  keyboardEditing,
  keyboardGeneric,
  windows,
  filesCreate,
  filesFind,
  filesCreateRenameCopy,
  filesDeleteRestore,
  filesZipCopy,
  filesGeneric,
  appsChooseForTask,
  appsRankSources,
  appsUpdateAndRemove,
  appsScreenshotAndPrint,
  appsOfficialSource,
  browserTabsAndSignOut,
  browserVerifyDomain,
  browserDownloadUpload,
  browserGeneric,
  searchCredibility,
  emailInboxTriage,
  emailComposeBasic,
  emailComposePdfArchiveReport,
  sharingGroupRoles,
  sharingGeneric,
  documentDraftDocx,
  documentSectionsAndTable,
  documentPreviewPdfExport,
  spreadsheetExpenseEntry3,
  spreadsheetSumAverage5,
  spreadsheetSortFilterChart,
  spreadsheetGeneric,
  slidesFivePlan,
  securityPasswordMfa,
  securityAppPermissions,
  securityBackupAndWindowsSecurity,
  securityAiPrivacyVerify,
  phishingScholarshipReport,
  phishingGeneric,
  troubleshootingNetworkOutage,
  troubleshootingBrowserFreeze,
  troubleshootingEditorFreeze,
  troubleshootingBluetoothAudio,
  troubleshootingDiskUpdatePrinter,
  troubleshootingGeneric,
  capstone,
  unknown,
}

const Map<String, ComputerSimulatorVariant> computerSimulatorVariantByLessonId =
    {
      // Module 00
      'lesson_computer_00_01': ComputerSimulatorVariant.orientationWorkflow,
      'lesson_computer_00_02': ComputerSimulatorVariant.orientationSafety,
      // Module 01
      'lesson_computer_01_01': ComputerSimulatorVariant.orientationDeviceChoice,
      'lesson_computer_01_02':
          ComputerSimulatorVariant.orientationInputOutputGrouping,
      'lesson_computer_01_03':
          ComputerSimulatorVariant.orientationHardwareSoftwareGrouping,
      'lesson_computer_01_04': ComputerSimulatorVariant.anatomy,
      // Module 02
      'lesson_computer_02_01': ComputerSimulatorVariant.mouse,
      'lesson_computer_02_02': ComputerSimulatorVariant.keyboardBasics,
      'lesson_computer_02_03': ComputerSimulatorVariant.keyboardShortcuts,
      'lesson_computer_02_04': ComputerSimulatorVariant.keyboardEditing,
      // Module 03
      'lesson_computer_03_01': ComputerSimulatorVariant.windows,
      'lesson_computer_03_02': ComputerSimulatorVariant.windows,
      'lesson_computer_03_03': ComputerSimulatorVariant.windows,
      'lesson_computer_03_04': ComputerSimulatorVariant.windows,
      'lesson_computer_03_05': ComputerSimulatorVariant.windows,
      // Module 04
      'lesson_computer_04_01': ComputerSimulatorVariant.filesCreate,
      'lesson_computer_04_02': ComputerSimulatorVariant.filesFind,
      'lesson_computer_04_03': ComputerSimulatorVariant.filesCreateRenameCopy,
      'lesson_computer_04_04': ComputerSimulatorVariant.filesDeleteRestore,
      'lesson_computer_04_05': ComputerSimulatorVariant.filesZipCopy,
      // Module 05
      'lesson_computer_05_01': ComputerSimulatorVariant.appsChooseForTask,
      'lesson_computer_05_02': ComputerSimulatorVariant.appsRankSources,
      'lesson_computer_05_03': ComputerSimulatorVariant.appsUpdateAndRemove,
      'lesson_computer_05_04': ComputerSimulatorVariant.appsScreenshotAndPrint,
      // Module 06
      'lesson_computer_06_01':
          ComputerSimulatorVariant.troubleshootingNetworkOutage,
      'lesson_computer_06_02': ComputerSimulatorVariant.browserTabsAndSignOut,
      'lesson_computer_06_03': ComputerSimulatorVariant.browserVerifyDomain,
      'lesson_computer_06_04': ComputerSimulatorVariant.searchCredibility,
      'lesson_computer_06_05': ComputerSimulatorVariant.browserDownloadUpload,
      // Module 07
      'lesson_computer_07_01': ComputerSimulatorVariant.emailInboxTriage,
      'lesson_computer_07_02': ComputerSimulatorVariant.emailComposeBasic,
      'lesson_computer_07_03':
          ComputerSimulatorVariant.emailComposePdfArchiveReport,
      'lesson_computer_07_04': ComputerSimulatorVariant.sharingGroupRoles,
      // Module 08
      'lesson_computer_08_01': ComputerSimulatorVariant.documentDraftDocx,
      'lesson_computer_08_02':
          ComputerSimulatorVariant.documentSectionsAndTable,
      'lesson_computer_08_03':
          ComputerSimulatorVariant.documentPreviewPdfExport,
      'lesson_computer_08_04':
          ComputerSimulatorVariant.spreadsheetExpenseEntry3,
      'lesson_computer_08_05': ComputerSimulatorVariant.spreadsheetSumAverage5,
      'lesson_computer_08_06':
          ComputerSimulatorVariant.spreadsheetSortFilterChart,
      'lesson_computer_08_07': ComputerSimulatorVariant.slidesFivePlan,
      // Module 09
      'lesson_computer_09_01': ComputerSimulatorVariant.securityPasswordMfa,
      'lesson_computer_09_02':
          ComputerSimulatorVariant.phishingScholarshipReport,
      'lesson_computer_09_03': ComputerSimulatorVariant.securityAppPermissions,
      'lesson_computer_09_04':
          ComputerSimulatorVariant.securityBackupAndWindowsSecurity,
      'lesson_computer_09_05': ComputerSimulatorVariant.securityAiPrivacyVerify,
      // Module 10
      'lesson_computer_10_01':
          ComputerSimulatorVariant.troubleshootingBrowserFreeze,
      'lesson_computer_10_02':
          ComputerSimulatorVariant.troubleshootingEditorFreeze,
      'lesson_computer_10_03':
          ComputerSimulatorVariant.troubleshootingBluetoothAudio,
      'lesson_computer_10_04':
          ComputerSimulatorVariant.troubleshootingDiskUpdatePrinter,
      'lesson_computer_10_05': ComputerSimulatorVariant.capstone,
    };

/// Resolves the simulator variant strictly by [lessonId] when available,
/// falling back to legacy activity kind/task heuristics only when [lessonId]
/// is omitted (e.g., standalone widget unit tests).
ComputerSimulatorVariant resolveComputerSimulatorVariant({
  String? lessonId,
  required ComputerLessonActivity activity,
}) {
  if (lessonId != null) {
    final mapped = computerSimulatorVariantByLessonId[lessonId];
    if (mapped != null) return mapped;
  }

  final task = legacyUzbekSpelling(activity.task).replaceAll('‘', "'").replaceAll('’', "'").toLowerCase();
  switch (activity.kind) {
    case 'mouse':
      return ComputerSimulatorVariant.mouse;
    case 'keyboard':
      if (task.contains("bo'sh joy qo'shish")) {
        return ComputerSimulatorVariant.keyboardBasics;
      }
      if (task.contains('matnni saqlang')) {
        return ComputerSimulatorVariant.keyboardShortcuts;
      }
      if (task.contains('takrorni tuzating')) {
        return ComputerSimulatorVariant.keyboardEditing;
      }
      return ComputerSimulatorVariant.keyboardGeneric;
    case 'windows':
      return ComputerSimulatorVariant.windows;
    case 'files':
      return ComputerSimulatorVariant.filesGeneric;
    case 'anatomy':
      return ComputerSimulatorVariant.anatomy;
    case 'spreadsheet':
      if (task.contains('diagram')) {
        return ComputerSimulatorVariant.spreadsheetSortFilterChart;
      }
      if (task.contains("o'rtacha xarajat")) {
        return ComputerSimulatorVariant.spreadsheetSumAverage5;
      }
      if (task.contains("xarajatlar ro'yxati")) {
        return ComputerSimulatorVariant.spreadsheetExpenseEntry3;
      }
      return ComputerSimulatorVariant.spreadsheetGeneric;
    case 'document':
      if (task.contains('uch qatorli jadval')) {
        return ComputerSimulatorVariant.documentSectionsAndTable;
      }
      if (task.contains('pdf ga eksport')) {
        return ComputerSimulatorVariant.documentPreviewPdfExport;
      }
      return ComputerSimulatorVariant.documentDraftDocx;
    case 'slides':
      return ComputerSimulatorVariant.slidesFivePlan;
    case 'email':
      if (task.contains('inbox')) {
        return ComputerSimulatorVariant.emailInboxTriage;
      }
      if (task.contains('arxivlab') || task.contains('1 mb')) {
        return ComputerSimulatorVariant.emailComposePdfArchiveReport;
      }
      return ComputerSimulatorVariant.emailComposeBasic;
    case 'sharing':
      if (task.contains('uch guruhdosh')) {
        return ComputerSimulatorVariant.sharingGroupRoles;
      }
      return ComputerSimulatorVariant.sharingGeneric;
    case 'phishing':
      if (task.contains('stipendiya')) {
        return ComputerSimulatorVariant.phishingScholarshipReport;
      }
      return ComputerSimulatorVariant.phishingGeneric;
    case 'security':
      if (task.contains('kontaktlar') || task.contains('joylashuv')) {
        return ComputerSimulatorVariant.securityAppPermissions;
      }
      if (task.contains('tashqi disk')) {
        return ComputerSimulatorVariant.securityBackupAndWindowsSecurity;
      }
      if (task.contains('31-dekabrgacha')) {
        return ComputerSimulatorVariant.securityAiPrivacyVerify;
      }
      return ComputerSimulatorVariant.securityPasswordMfa;
    case 'troubleshooting':
      if (task.contains('router simlarini')) {
        return ComputerSimulatorVariant.troubleshootingNetworkOutage;
      }
      if (task.contains('brauzer javob bermayapti')) {
        return ComputerSimulatorVariant.troubleshootingBrowserFreeze;
      }
      if (task.contains('muharriri 30 soniyadan')) {
        return ComputerSimulatorVariant.troubleshootingEditorFreeze;
      }
      if (task.contains('bluetooth')) {
        return ComputerSimulatorVariant.troubleshootingBluetoothAudio;
      }
      if (task.contains('diskda joy kam')) {
        return ComputerSimulatorVariant.troubleshootingDiskUpdatePrinter;
      }
      return ComputerSimulatorVariant.troubleshootingGeneric;
    case 'browser':
      if (task.contains('bir tabda')) {
        return ComputerSimulatorVariant.browserTabsAndSignOut;
      }
      if (task.contains('mybank.uz')) {
        return ComputerSimulatorVariant.browserVerifyDomain;
      }
      if (task.contains('pdf topshiriq')) {
        return ComputerSimulatorVariant.browserDownloadUpload;
      }
      return ComputerSimulatorVariant.browserGeneric;
    case 'search':
      return ComputerSimulatorVariant.searchCredibility;
    case 'apps':
      if (task.contains('ariza tayyorlash')) {
        return ComputerSimulatorVariant.appsChooseForTask;
      }
      if (task.contains('store ilovasini yangilash')) {
        return ComputerSimulatorVariant.appsUpdateAndRemove;
      }
      if (task.contains('suratga oling')) {
        return ComputerSimulatorVariant.appsScreenshotAndPrint;
      }
      if (task.contains('free-download')) {
        return ComputerSimulatorVariant.appsRankSources;
      }
      return ComputerSimulatorVariant.appsOfficialSource;
    case 'capstone':
      return ComputerSimulatorVariant.capstone;
    case 'orientation':
      if (task.contains('guruhlang')) {
        return task.contains('mikrofon')
            ? ComputerSimulatorVariant.orientationInputOutputGrouping
            : ComputerSimulatorVariant.orientationHardwareSoftwareGrouping;
      }
      if (task.contains('haftada uch joyda') || task.contains('noutbuk')) {
        return ComputerSimulatorVariant.orientationDeviceChoice;
      }
      if (task.contains('suyuqlik')) {
        return ComputerSimulatorVariant.orientationSafety;
      }
      return ComputerSimulatorVariant.orientationWorkflow;
    default:
      return ComputerSimulatorVariant.unknown;
  }
}

List<String> resolveFileOperations(
  ComputerSimulatorVariant variant,
  String taskLower,
) {
  switch (variant) {
    case ComputerSimulatorVariant.filesCreate:
      return const ['create'];
    case ComputerSimulatorVariant.filesFind:
      return const ['find'];
    case ComputerSimulatorVariant.filesCreateRenameCopy:
      return const ['create', 'rename', 'copy'];
    case ComputerSimulatorVariant.filesDeleteRestore:
      return const ['delete', 'restore'];
    case ComputerSimulatorVariant.filesZipCopy:
      return const ['copy', 'zip'];
    default:
      final normTask = legacyUzbekSpelling(taskLower).replaceAll('‘', "'").replaceAll('’', "'").toLowerCase();
      final create =
          normTask.contains('papk') &&
          (normTask.contains('tuz') || normTask.contains('yar'));
      final restore =
          normTask.contains('tikla') || normTask.contains('qaytaring');
      final delete =
          normTask.contains("o'chir") ||
          normTask.contains('savat') ||
          normTask.contains('recycle bin');
      final rename =
          normTask.contains('nomini') || normTask.contains('nomlang');
      final copy = normTask.contains('nusxa') || normTask.contains('zaxira');
      final zip = normTask.contains('zip') || normTask.contains('arxiv');
      final find =
          normTask.contains('topib') || normTask.contains('qaysi papkada');
      final ops = <String>[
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
      return ops.isEmpty ? const ['move'] : ops;
  }
}
