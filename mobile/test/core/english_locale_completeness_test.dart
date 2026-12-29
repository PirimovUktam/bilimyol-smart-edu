import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/audio/lesson_audio_controller.dart';
import 'package:bilimyol_mobile/core/auth/account_deletion_service.dart';
import 'package:bilimyol_mobile/core/auth/auth_error_message.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/auth/post_sign_in.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/notifications/native_notifications.dart';
import 'package:bilimyol_mobile/core/storage/local_storage_service.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/data/datasources/flashcards_catalog.dart';
import 'package:bilimyol_mobile/data/device_sessions_service.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_lesson_repository.dart';
import 'package:bilimyol_mobile/data/services/demo_ai_tutor_service.dart';
import 'package:bilimyol_mobile/data/services/i_ai_tutor_service.dart';
import 'package:bilimyol_mobile/data/services/supabase_ai_tutor_service.dart';
import 'package:bilimyol_mobile/data/support_service.dart';
import 'package:bilimyol_mobile/domain/entities/course.dart';
import 'package:bilimyol_mobile/domain/entities/learning_path_node.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/domain/entities/skill.dart';
import 'package:bilimyol_mobile/domain/personalization/starter_question_feedback.dart';
import 'package:bilimyol_mobile/domain/repositories/i_course_repository.dart';
import 'package:bilimyol_mobile/domain/usecases/submit_lesson_answer_use_case.dart';
import 'package:bilimyol_mobile/domain/usecases/submit_reinforcement_use_case.dart';
import 'package:bilimyol_mobile/features/ai_tutor/ai_tutor_screen.dart';
import 'package:bilimyol_mobile/features/assignments/group_assignments_screen.dart';
import 'package:bilimyol_mobile/features/auth/forgot_password_screen.dart';
import 'package:bilimyol_mobile/features/auth/login_screen.dart';
import 'package:bilimyol_mobile/features/auth/register_screen.dart';
import 'package:bilimyol_mobile/features/auth/reset_password_screen.dart';
import 'package:bilimyol_mobile/features/auth/welcome_screen.dart';
import 'package:bilimyol_mobile/features/course_selection/course_selection_screen.dart';
import 'package:bilimyol_mobile/features/dashboard/dashboard_screen.dart';
import 'package:bilimyol_mobile/features/help/support_screen.dart';
import 'package:bilimyol_mobile/features/knowledge_map/knowledge_map_screen.dart';
import 'package:bilimyol_mobile/features/lesson/flashcard_deck_widget.dart';
import 'package:bilimyol_mobile/features/lesson/interactive_lesson_screen.dart';
import 'package:bilimyol_mobile/features/lesson/turkish_experience_widgets.dart';
import 'package:bilimyol_mobile/features/onboarding/onboarding_screen.dart';
import 'package:bilimyol_mobile/features/placement/placement_test_screen.dart';
import 'package:bilimyol_mobile/features/profile/device_sessions_screen.dart';
import 'package:bilimyol_mobile/features/profile/profile_screen.dart';
import 'package:bilimyol_mobile/features/progress/progress_screen.dart';
import 'package:bilimyol_mobile/features/reinforcement/reinforcement_sheet.dart';
import 'package:bilimyol_mobile/features/roadmap/roadmap_screen.dart';

class _NoOpAccountDeletionService implements AccountDeletionService {
  @override
  Future<void> deleteCurrentAccount() async {}
}

class _FakeDeviceSessionsService implements DeviceSessionsService {
  final List<DeviceSession> sessions;
  _FakeDeviceSessionsService(this.sessions);

  @override
  Future<List<DeviceSession>> list() async => sessions;

  @override
  Future<bool> revoke(String sessionId) async => true;

  @override
  Future<void> touch({bool force = false}) async {}
}

class _NullDifficultyCourseRepo implements ICourseRepository {
  final InMemoryCourseRepository _inner = InMemoryCourseRepository();

  @override
  Future<List<Course>> getAllCourses() => _inner.getAllCourses();

  @override
  Future<Course?> getCourseById(String id) => _inner.getCourseById(id);

  @override
  Future<List<Skill>> getSkillsByCourseId(String courseId) =>
      _inner.getSkillsByCourseId(courseId);

  @override
  Future<List<Question>> getPlacementQuestions(String courseId) async => const [
    Question(
      id: 'q_null_diff',
      courseId: 'course_math_01',
      skillId: 'skill_math_algebra',
      text: 'Test?',
      options: ['A', 'B'],
      correctIndex: 0,
      difficulty: null,
      explanation: 'Exp',
    ),
  ];
}

/// Exercises every getter and parameterized string method in [AppStrings] so
/// missing or untranslated English strings are caught immediately.
Map<String, String> _collectAllAppStrings(AppStrings s) {
  return {
    'brandTag': s.brandTag,
    'brandSubtitle': s.brandSubtitle,
    'navHome': s.navHome,
    'navRoadmap': s.navRoadmap,
    'navAiTutor': s.navAiTutor,
    'navProgress': s.navProgress,
    'navProfile': s.navProfile,
    'back': s.back,
    'retry': s.retry,
    'cancel': s.cancel,
    'save': s.save,
    'close': s.close,
    'loading': s.loading,
    'errorTitle': s.errorTitle,
    'errorSubtitle': s.errorSubtitle,
    'demoBanner': s.demoBanner,
    'demoReset': s.demoReset,
    'demoResetSuccess': s.demoResetSuccess,
    'demoResetFailed': s.demoResetFailed,
    'tourConceptPill': s.tourConceptPill,
    'tourStepCounter': s.tourStepCounter(1, 3),
    'tourReplayAction': s.tourReplayAction,
    'tourThemeToggleTooltip': s.tourThemeToggleTooltip,
    'tourLanguageToggleTooltip': s.tourLanguageToggleTooltip,
    'tourNext': s.tourNext,
    'tourSkip': s.tourSkip,
    'tourFinish': s.tourFinish,
    'tourSlide1Title': s.tourSlide1Title,
    'tourSlide1Body': s.tourSlide1Body,
    'tourSlide1VisualTitle': s.tourSlide1VisualTitle,
    'tourSlide1Chip1': s.tourSlide1Chip1,
    'tourSlide1Chip2': s.tourSlide1Chip2,
    'tourSlide1Chip3': s.tourSlide1Chip3,
    'tourSlide2Title': s.tourSlide2Title,
    'tourSlide2Body': s.tourSlide2Body,
    'tourSlide2InteractiveHint': s.tourSlide2InteractiveHint,
    'tourSlide2MiniLessonTitle': s.tourSlide2MiniLessonTitle('Qöşiş va ayiriş'),
    'tourSlide2MiniQuestionText': s.tourSlide2MiniQuestionText('4 + 2 = ?'),
    'tourSlide2CorrectFeedback': s.tourSlide2CorrectFeedback,
    'tourSlide2WrongFeedback': s.tourSlide2WrongFeedback,
    'tourSlide3Title': s.tourSlide3Title,
    'tourSlide3Body': s.tourSlide3Body,
    'tourSlide3MasteredBadge': s.tourSlide3MasteredBadge,
    'tourSlide3NextBadge': s.tourSlide3NextBadge,
    'tourSlide3NextLessonTitle': s.tourSlide3NextLessonTitle,
    'tourSlide3XpChip': s.tourSlide3XpChip,
    'authTagline': s.authTagline,
    'authHeroHeadline1': s.authHeroHeadline1,
    'authHeroHeadline2': s.authHeroHeadline2,
    'authHeroSubtitle': s.authHeroSubtitle,
    'loginTitle': s.loginTitle,
    'loginSubtitle': s.loginSubtitle,
    'emailLabel': s.emailLabel,
    'emailHint': s.emailHint,
    'passwordLabel': s.passwordLabel,
    'passwordPlaceholder': s.passwordPlaceholder,
    'passwordShowTooltip': s.passwordShowTooltip,
    'passwordHideTooltip': s.passwordHideTooltip,
    'orDivider': s.orDivider,
    'continueWithGoogle': s.continueWithGoogle,
    'googleSignInFailed': s.googleSignInFailed,
    'completingSignIn': s.completingSignIn,
    'legalNoticePrefix': s.legalNoticePrefix,
    'termsOfService': s.termsOfService,
    'legalAnd': s.legalAnd,
    'privacyPolicyConsent': s.privacyPolicyConsent,
    'legalNoticeSuffix': s.legalNoticeSuffix,
    'noAccountQuestion': s.noAccountQuestion,
    'haveAccountQuestion': s.haveAccountQuestion,
    'loginAction': s.loginAction,
    'demoEnterAction': s.demoEnterAction,
    'demoLessonGateTitle': s.demoLessonGateTitle,
    'demoLessonGateDescription': s.demoLessonGateDescription,
    'demoLessonGateRegisterAction': s.demoLessonGateRegisterAction,
    'demoLessonGateLoginAction': s.demoLessonGateLoginAction,
    'registerAction': s.registerAction,
    'registerHeading': s.registerHeading,
    'firstNameLabel': s.firstNameLabel,
    'firstNameHint': s.firstNameHint,
    'registerEmailLabel': s.registerEmailLabel,
    'registerPasswordLabel': s.registerPasswordLabel,
    'passwordMin8Hint': s.passwordMin8Hint,
    'passwordMin6Hint': s.passwordMin6Hint,
    'confirmPasswordLabel': s.confirmPasswordLabel,
    'confirmPasswordHint': s.confirmPasswordHint,
    'createAccountAction': s.createAccountAction,
    'forgotPassword': s.forgotPassword,
    'resetPasswordTitle': s.resetPasswordTitle,
    'forgotPasswordHeading': s.forgotPasswordHeading,
    'forgotPasswordSubtitle': s.forgotPasswordSubtitle,
    'sendResetLinkAction': s.sendResetLinkAction,
    'resetLinkSentTitle': s.resetLinkSentTitle,
    'resetLinkSentBody': s.resetLinkSentBody('user@example.com'),
    'backToLoginAction': s.backToLoginAction,
    'newPasswordHeading': s.newPasswordHeading,
    'passwordUpdatedHeading': s.passwordUpdatedHeading,
    'newPasswordLabel': s.newPasswordLabel,
    'repeatPasswordLabel': s.repeatPasswordLabel,
    'savePasswordAction': s.savePasswordAction,
    'emptyLoginFieldsError': s.emptyLoginFieldsError,
    'emptyRegisterFieldsError': s.emptyRegisterFieldsError,
    'invalidEmailError': s.invalidEmailError,
    'shortPassword8Error': s.shortPassword8Error,
    'shortPassword6Error': s.shortPassword6Error,
    'passwordMismatchError': s.passwordMismatchError,
    'authServiceUnavailable': s.authServiceUnavailable,
    'authServiceOfflineShort': s.authServiceOfflineShort,
    'demoNoRegisterError': s.demoNoRegisterError,
    'demoNoResetError': s.demoNoResetError,
    'registerEmailConfirmNotice': s.registerEmailConfirmNotice,
    'resetSaveFailedError': s.resetSaveFailedError,
    'signOutFailedError': s.signOutFailedError,
    'switchSubjectTooltip': s.switchSubjectTooltip,
    'profileLoadFailed': s.profileLoadFailed,
    'chooseCoursePrompt': s.chooseCoursePrompt,
    'searchCoursesHint': s.searchCoursesHint,
    'streakDays': s.streakDays(4),
    'defaultLearnerName': s.defaultLearnerName,
    'heroGreeting': s.heroGreeting('Aziz'),
    'heroContinuePrompt': s.heroContinuePrompt,
    'heroFocusNeedsPlan': s.heroFocusNeedsPlan,
    'heroSubtitleNeedsPlan': s.heroSubtitleNeedsPlan,
    'heroSubtitleStarter': s.heroSubtitleStarter,
    'heroSubtitleDefault': s.heroSubtitleDefault,
    'openFirstLesson': s.openFirstLesson,
    'openRoadmap': s.openRoadmap,
    'lessonsRatio': s.lessonsRatio(2, 10),
    'dailyMinutesLabel': s.dailyMinutesLabel(15),
    'streakSubtitle': s.streakSubtitle,
    'completedCountLabel': s.completedCountLabel(3),
    'completedSubtitle': s.completedSubtitle,
    'progressLabel': s.progressLabel,
    'yolchiTutorHeader': s.yolchiTutorHeader,
    'yolchiTutorDesc': s.yolchiTutorDesc,
    'openChat': s.openChat,
    'startLevelBtn': s.startLevelBtn,
    'optionalDiagnosticBtn': s.optionalDiagnosticBtn,
    'lessonLoadFailed': s.lessonLoadFailed,
    'continueLearning': s.continueLearning,
    'todayGoal': s.todayGoal,
    'myCourses': s.myCourses,
    'tabActive': s.tabActive,
    'tabRecommended': s.tabRecommended,
    'tabAll': s.tabAll,
    'chooseSubject': s.chooseSubject,
    'noMatchingCourses': s.noMatchingCourses,
    'onboardingQuestion': s.onboardingQuestion,
    'startFromZero': s.startFromZero,
    'startFirstLesson': s.startFirstLesson,
    'diagnosticTitle': s.diagnosticTitle,
    'diagnosticResultTitle': s.diagnosticResultTitle,
    'placementFastTapNotice': s.placementFastTapNotice,
    'nextQuestion': s.nextQuestion,
    'viewResults': s.viewResults,
    'knowledgeMapTitle': s.knowledgeMapTitle,
    'startNode': s.startNode,
    'practiceNode': s.practiceNode,
    'repeatNode': s.repeatNode,
    'lockedNode': s.lockedNode,
    'lessonLabel': s.lessonLabel,
    'lessonBodyLanguageNotice': s.lessonBodyLanguageNotice,
    'aiTranslationBadge': s.aiTranslationBadge,
    'nextStep': s.nextStep,
    'checkAnswer': s.checkAnswer,
    'askYolchiTooltip': s.askYolchiTooltip,
    'dictionaryTooltip': s.dictionaryTooltip,
    'speakerDefault': s.speakerDefault,
    'audioPlayerLabel': s.audioPlayerLabel,
    'backToRoadmapTooltip': s.backToRoadmapTooltip,
    'lessonDataMissing': s.lessonDataMissing,
    'returnToRoadmap': s.returnToRoadmap,
    'crossCourseLessonError': s.crossCourseLessonError,
    'stepOf': s.stepOf(1, 5),
    'lessonFinish': s.lessonFinish,
    'interactiveQuestionBadge': s.interactiveQuestionBadge,
    'correctOptionBadge': s.correctOptionBadge,
    'yourChoiceBadge': s.yourChoiceBadge,
    'selectedBadge': s.selectedBadge,
    'youSelected': s.youSelected('A'),
    'correctAnswerIs': s.correctAnswerIs('B'),
    'correctAnswerToast': s.correctAnswerToast,
    'lessonCompletedToast': s.lessonCompletedToast,
    'nextStepHint': s.nextStepHint,
    'nextStepWrongGuidance': s.nextStepWrongGuidance,
    'yolchiAnalysisBtn': s.yolchiAnalysisBtn,
    'reinforceTopicBtn': s.reinforceTopicBtn,
    'retryWithNewVariant': s.retryWithNewVariant,
    'preparingVariant': s.preparingVariant,
    'yolchiNextExampleHint': s.yolchiNextExampleHint,
    'variantExhaustedNotice': s.variantExhaustedNotice,
    'recheckVariant': s.recheckVariant,
    'getNewVariant': s.getNewVariant,
    'needsVariantDescription': s.needsVariantDescription,
    'variantError': s.variantError,
    'interactiveGraphTitle': s.interactiveGraphTitle,
    'yolchiMistakeAnalysisTitle': s.yolchiMistakeAnalysisTitle,
    'yolchiAnalyzingLabel': s.yolchiAnalyzingLabel,
    'yolchiReadyExplanation': s.yolchiReadyExplanation,
    'yolchiAiExplanation': s.yolchiAiExplanation,
    'yolchiExplanationLoadFailed': s.yolchiExplanationLoadFailed,
    'backToLesson': s.backToLesson,
    'dictionaryTitle': s.dictionaryTitle,
    'dictionaryCloseTooltip': s.dictionaryCloseTooltip,
    'dictionarySubtitle': s.dictionarySubtitle,
    'dictionaryWordLabel': s.dictionaryWordLabel,
    'dictionaryWordHint': s.dictionaryWordHint,
    'dictionarySearchAction': s.dictionarySearchAction,
    'dictionarySearching': s.dictionarySearching,
    'dictionaryInvalidWord': s.dictionaryInvalidWord,
    'dictionaryNotFound': s.dictionaryNotFound,
    'dictionaryServerError': s.dictionaryServerError,
    'dictionaryNetworkError': s.dictionaryNetworkError,
    'dictionarySourceFooter': s.dictionarySourceFooter,
    'reinforcementBadge': s.reinforcementBadge,
    'xpRewardBadge': s.xpRewardBadge,
    'reinforcementSubtitle': s.reinforcementSubtitle,
    'checkAnswerBtn': s.checkAnswerBtn,
    'reinforcementSaveFailed': s.reinforcementSaveFailed,
    'reinforcementLoadFailed': s.reinforcementLoadFailed,
    'greatResultTitle': s.greatResultTitle,
    'reinforcementSuccessBody': s.reinforcementSuccessBody,
    'oldScoreLabel': s.oldScoreLabel,
    'newScoreLabel': s.newScoreLabel,
    'xpAddedBadge': s.xpAddedBadge(20),
    'nextTopicUnlockedMsg': s.nextTopicUnlockedMsg,
    'goToDashboardBtn': s.goToDashboardBtn,
    'pageNotFound': s.pageNotFound('/missing'),
    'goHomeBtn': s.goHomeBtn,
    'aiTutorSubtitle': s.aiTutorSubtitle,
    'progressOverview': s.progressOverview,
    'myProfile': s.myProfile,
    'profilePersonal': s.profilePersonal,
    'profileAccount': s.profileAccount,
    'profileLearning': s.profileLearning,
    'profileLevel': s.profileLevel,
    'profileNotSet': s.profileNotSet,
    'profileFirstName': s.profileFirstName,
    'profileLastName': s.profileLastName,
    'profileUsername': s.profileUsername,
    'profileUsernameHint': s.profileUsernameHint,
    'profileUsernameInvalid': s.profileUsernameInvalid,
    'profileUsernameRequired': s.profileUsernameRequired,
    'profileUsernameReserved': s.profileUsernameReserved,
    'profileUsernameTaken': s.profileUsernameTaken,
    'profileUsernameChecking': s.profileUsernameChecking,
    'profileUsernameAvailable': s.profileUsernameAvailable,
    'profileEdit': s.profileEdit,
    'profileSaved': s.profileSaved,
    'profileSaveFailed': s.profileSaveFailed,
    'profileSecurity': s.profileSecurity,
    'profileResetPassword': s.profileResetPassword,
    'profileDevices': s.profileDevices,
    'profileSupportCenter': s.profileSupportCenter,
    'profileDevicesSubtitle': s.profileDevicesSubtitle,
    'profileDevicesLoadFailed': s.profileDevicesLoadFailed,
    'profileDevicesEmpty': s.profileDevicesEmpty,
    'profileDevicesCurrent': s.profileDevicesCurrent,
    'profileDevicesSignedInAt': s.profileDevicesSignedInAt,
    'profileDevicesLastActive': s.profileDevicesLastActive,
    'profileDevicesSignOut': s.profileDevicesSignOut,
    'profileDevicesSignOutTitle': s.profileDevicesSignOutTitle,
    'profileDevicesSignOutConfirm': s.profileDevicesSignOutConfirm,
    'profileDevicesSignOutFailed': s.profileDevicesSignOutFailed,
    'profileDevicesDisconnectNote': s.profileDevicesDisconnectNote,
    'profileDevicesJustNow': s.profileDevicesJustNow,
    'profileDevicesMinutesAgo': s.profileDevicesMinutesAgo(5),
    'profileDevicesHoursAgo': s.profileDevicesHoursAgo(2),
    'profileDevicesDaysAgo': s.profileDevicesDaysAgo(3),
    'profileResetLinkPrompt': s.profileResetLinkPrompt('user@example.com'),
    'profileViewProgress': s.profileViewProgress,
    'learningSettings': s.learningSettings,
    'languageLabel': s.languageLabel,
    'languageUz': s.languageUz,
    'languageRu': s.languageRu,
    'languageEn': s.languageEn,
    'themeLabel': s.themeLabel,
    'themeSystem': s.themeSystem,
    'themeLight': s.themeLight,
    'themeDark': s.themeDark,
    'logout': s.logout,
    'deleteAccountAction': s.deleteAccountAction,
    'deleteAccountTitle': s.deleteAccountTitle,
    'deleteAccountWarning': s.deleteAccountWarning,
    'deleteAccountCheckbox': s.deleteAccountCheckbox,
    'deleteAccountConfirmAction': s.deleteAccountConfirmAction,
    'deleteAccountFailed': s.deleteAccountFailed,
    'deleteAccountLastSuperAdmin': s.deleteAccountLastSuperAdmin,
    'notificationsLabel': s.notificationsLabel,
    'accountReminder': s.accountReminder,
    'accountReminderTime': s.accountReminderTime,
    'deviceNotifications': s.deviceNotifications,
    'notificationTest': s.notificationTest,
    'notificationTestSent': s.notificationTestSent,
    'notificationUnavailable': s.notificationUnavailable,
    'notificationPermissionDenied': s.notificationPermissionDenied,
    'notificationRequestFailed': s.notificationRequestFailed,
    'notificationsUnreadTooltip': s.notificationsUnreadTooltip(3),
    'notificationsNewCount': s.notificationsNewCount(2),
    'notificationsMarkAllRead': s.notificationsMarkAllRead,
    'notificationsEmptyTitle': s.notificationsEmptyTitle,
    'notificationsEmptySubtitle': s.notificationsEmptySubtitle,
    'notificationsLoadError': s.notificationsLoadError,
    'notificationsUnreadLabel': s.notificationsUnreadLabel,
    'notificationKindNews': s.notificationKindNews,
    'notificationKindAnnouncement': s.notificationKindAnnouncement,
    'notificationKindCourseUpdate': s.notificationKindCourseUpdate,
    'notificationKindSystem': s.notificationKindSystem,
    'notificationKindWarning': s.notificationKindWarning,
    'notificationKindSupportReply': s.notificationKindSupportReply,
    'notificationOpenTicket': s.notificationOpenTicket,
    'timeJustNow': s.timeJustNow,
    'timeMinutesAgo': s.timeMinutesAgo(7),
    'timeHoursAgo': s.timeHoursAgo(4),
    'timeDaysAgo': s.timeDaysAgo(2),
    'shortDateWithYear': s.shortDateWithYear(15, 3, 2026),
    'profileBadgeDemo': s.profileBadgeDemo,
    'profileBadgeStudent': s.profileBadgeStudent,
    'profileDemoAccount': s.profileDemoAccount,
    'profileNoEmail': s.profileNoEmail,
    'statXpLabel': s.statXpLabel,
    'statStreakLabel': s.statStreakLabel,
    'statSubjectLabel': s.statSubjectLabel,
    'editNameAction': s.editNameAction,
    'editNameDialogTitle': s.editNameDialogTitle,
    'editNameFieldLabel': s.editNameFieldLabel,
    'editNameEmptyError': s.editNameEmptyError,
    'editNameSaved': s.editNameSaved,
    'editNameFailed': s.editNameFailed,
    'switchSubjectAction': s.switchSubjectAction,
    'adjustStartLevelAction': s.adjustStartLevelAction,
    'demoResetAction': s.demoResetAction,
    'coursesCatalogPill': s.coursesCatalogPill,
    'coursesHeading': s.coursesHeading,
    'coursesHighlight': s.coursesHighlight,
    'coursesSubtitle': s.coursesSubtitle,
    'entryPhysics': s.entryPhysics,
    'entryTurkish': s.entryTurkish,
    'selectedBadgeLabel': s.selectedBadgeLabel,
    'lessonsXpMeta': s.lessonsXpMeta(2, 12, 150),
    'coursesEmptyTitle': s.coursesEmptyTitle,
    'courseLoadError': s.courseLoadError,
    'courseSelectError': s.courseSelectError,
    'studyPlanTitle': s.studyPlanTitle,
    'onboardingSubtitle': s.onboardingSubtitle,
    'levelBeginnerDesc': s.levelBeginnerDesc,
    'levelIntermediateTitle': s.levelIntermediateTitle,
    'levelIntermediateDesc': s.levelIntermediateDesc,
    'levelAdvancedTitle': s.levelAdvancedTitle,
    'levelAdvancedDesc': s.levelAdvancedDesc,
    'levelPillBeginner': s.levelPillBeginner,
    'levelPillIntermediate': s.levelPillIntermediate,
    'levelPillAdvanced': s.levelPillAdvanced,
    'entryStart': s.entryStart,
    'entryIntro': s.entryIntro,
    'entryGuided': s.entryGuided,
    'entryGuidedHint': s.entryGuidedHint,
    'entryMap': s.entryMap,
    'entryMapHint': s.entryMapHint,
    'entryDiagnostic': s.entryDiagnostic,
    'entryDiagnosticHint': s.entryDiagnosticHint,
    'entryTestFirst': s.entryTestFirst,
    'entryTestExplain': s.entryTestExplain,
    'entryTestAction': s.entryTestAction,
    'sharedPlanTiming': s.sharedPlanTiming,
    'entryGoal': s.entryGoal,
    'entryMastery': s.entryMastery,
    'entryExamPrep': s.entryExamPrep,
    'entrySkillsBoost': s.entrySkillsBoost,
    'entryLogic': s.entryLogic,
    'entryMathematics': s.entryMathematics,
    'entryEnglish': s.entryEnglish,
    'entryIt': s.entryIt,
    'entryExamHint': s.entryExamHint,
    'entryPracticeHint': s.entryPracticeHint,
    'goalLabel': s.goalLabel,
    'goalMastery': s.goalMastery,
    'goalExamPrep': s.goalExamPrep,
    'goalSkillsBoost': s.goalSkillsBoost,
    'dailyTimeLabel': s.dailyTimeLabel,
    'minutesOption': s.minutesOption(20),
    'beginnerTrackNote': s.beginnerTrackNote,
    'adaptiveTrackNote': s.adaptiveTrackNote,
    'starterLessonLoadFailed': s.starterLessonLoadFailed,
    'planSaveFailed': s.planSaveFailed,
    'chooseSubjectFirstPrompt': s.chooseSubjectFirstPrompt,
    'quickDemoBtn': s.quickDemoBtn,
    'questionCounter': s.questionCounter(2, 10),
    'diffEasy': s.diffEasy,
    'diffMedium': s.diffMedium,
    'diffHard': s.diffHard,
    'placementConfirmTitle': s.placementConfirmTitle,
    'placementConfirmBody': s.placementConfirmBody,
    'placementConfirmSubmit': s.placementConfirmSubmit,
    'placementSubmitError': s.placementSubmitError,
    'reloadSession': s.reloadSession,
    'diagnosticReadyBadge': s.diagnosticReadyBadge,
    'placementDoneTitle': s.placementDoneTitle,
    'placementCorrectSummary': s.placementCorrectSummary(8, 10),
    'diagnosticHandoffNote': s.diagnosticHandoffNote,
    'skillBreakdownTitle': s.skillBreakdownTitle,
    'viewPersonalPath': s.viewPersonalPath,
    'retakePlacement': s.retakePlacement,
    'answersReviewTitle': s.answersReviewTitle,
    'answerCorrectTag': s.answerCorrectTag,
    'answerWrongTag': s.answerWrongTag,
    'yourAnswerLine': s.yourAnswerLine('A'),
    'correctAnswerLine': s.correctAnswerLine('B'),
    'calculatingResults': s.calculatingResults,
    'buildingKnowledgeMap': s.buildingKnowledgeMap,
    'preparingQuestions': s.preparingQuestions,
    'questionsLoadFailed': s.questionsLoadFailed,
    'questionsLoadingDesc': s.questionsLoadingDesc,
    'myRoadmapTitle': s.myRoadmapTitle,
    'roadmapPill': s.roadmapPill,
    'roadmapHeading': s.roadmapHeading,
    'roadmapHighlight': s.roadmapHighlight,
    'roadmapSubtitle': s.roadmapSubtitle,
    'roadmapSummaryTitle': s.roadmapSummaryTitle,
    'roadmapStepsProgress': s.roadmapStepsProgress(3, 12),
    'roadmapLoadError': s.roadmapLoadError,
    'roadmapEmptyTitle': s.roadmapEmptyTitle,
    'optionalTag': s.optionalTag,
    'stageNumLabel': s.stageNumLabel(2),
    'statusReviewDue': s.statusReviewDue,
    'statusReinforcement': s.statusReinforcement,
    'statusMastered': s.statusMastered,
    'statusCompleted100': s.statusCompleted100,
    'statusActiveLesson': s.statusActiveLesson,
    'statusAvailable': s.statusAvailable,
    'statusInProgress': s.statusInProgress,
    'statusPrerequisiteNeeded': s.statusPrerequisiteNeeded,
    'minutesDuration': s.minutesDuration(12),
    'overallMastery': s.overallMastery,
    'knowledgeMapBannerDesc': s.knowledgeMapBannerDesc,
    'weakLinkBadge': s.weakLinkBadge,
    'weakSkillPrompt': s.weakSkillPrompt('Linear equations'),
    'weakSkillRoadmapNote': s.weakSkillRoadmapNote,
    'skillsAnalysisPill': s.skillsAnalysisPill,
    'skillsAnalysisTitle': s.skillsAnalysisTitle,
    'skillsAnalysisHighlight': s.skillsAnalysisHighlight,
    'adaptiveRoadmapCta': s.adaptiveRoadmapCta,
    'knowledgeMapEmptyPrompt': s.knowledgeMapEmptyPrompt,
    'progressScreenTitle': s.progressScreenTitle,
    'progressPill': s.progressPill,
    'progressSectionTitle': s.progressSectionTitle,
    'progressSectionHighlight': s.progressSectionHighlight,
    'progressSectionFull': s.progressSectionFull,
    'timeframeWeek': s.timeframeWeek,
    'timeframeMonth': s.timeframeMonth,
    'statCompletedLessons': s.statCompletedLessons,
    'statMastery': s.statMastery,
    'statStreak': s.statStreak,
    'statXpTotal': s.statXpTotal,
    'studyTimeTitle': s.studyTimeTitle,
    'studyTimeUnit': s.studyTimeUnit,
    'studyTimeSummary': s.studyTimeSummary(4, 55),
    'progressEmptyActivity': s.progressEmptyActivity,
    'progressActivityLoadFailed': s.progressActivityLoadFailed,
    'subjectBreakdownTitle': s.subjectBreakdownTitle,
    'achievementsTitle': s.achievementsTitle,
    'achievementsEarned': s.achievementsEarned(2, 4),
    'badgeFirstStepTitle': s.badgeFirstStepTitle,
    'badgeFirstStepDesc': s.badgeFirstStepDesc,
    'badge3DayStreakTitle': s.badge3DayStreakTitle,
    'badge3DayStreakDesc': s.badge3DayStreakDesc,
    'badgeExpertTitle': s.badgeExpertTitle,
    'badgeExpertDesc': s.badgeExpertDesc,
    'badgeMasterTitle': s.badgeMasterTitle,
    'badgeMasterDesc': s.badgeMasterDesc,
    'progressBannerTitleActive': s.progressBannerTitleActive,
    'progressBannerTitleIdle': s.progressBannerTitleIdle,
    'progressBannerBodyActive': s.progressBannerBodyActive(4, 220),
    'progressBannerBodyIdle': s.progressBannerBodyIdle,
    'aiTutorWelcomeMessage': s.aiTutorWelcomeMessage,
    'aiTutorStatusDemo': s.aiTutorStatusDemo,
    'aiTutorStatusOnline': s.aiTutorStatusOnline,
    'aiTutorStatusOffline': s.aiTutorStatusOffline,
    'aiTutorStatusPrompt': s.aiTutorStatusPrompt,
    'aiTutorInputHint': s.aiTutorInputHint,
    'aiTutorSendTooltip': s.aiTutorSendTooltip,
    'aiTutorGenericError': s.aiTutorGenericError,
    'adminPanelAction': s.adminPanelAction,
    'adminPanelDesc': s.adminPanelDesc,
    'ziyoParvoziTitle': s.ziyoParvoziTitle,
    'ziyoParvoziDesc': s.ziyoParvoziDesc,
    'ziyoParvoziPlayAction': s.ziyoParvoziPlayAction,
    'externalLinkFailed': s.externalLinkFailed,
    'groupAssignmentsPill': s.groupAssignmentsPill,
    'groupAssignmentsTitle': s.groupAssignmentsTitle,
    'groupAssignmentsSubtitle': s.groupAssignmentsSubtitle,
    'groupAssignmentsLoadError': s.groupAssignmentsLoadError,
    'groupAssignmentsDemoEmptyTitle': s.groupAssignmentsDemoEmptyTitle,
    'groupAssignmentsDemoEmptyBody': s.groupAssignmentsDemoEmptyBody,
    'groupAssignmentsEmptyTitle': s.groupAssignmentsEmptyTitle,
    'groupAssignmentsEmptyBody': s.groupAssignmentsEmptyBody,
    'groupAssignmentDueLabel': s.groupAssignmentDueLabel('Mar 15, 2026'),
    'groupAssignmentOpenAction': s.groupAssignmentOpenAction,
  };
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  GoogleFonts.config.allowRuntimeFetching = false;

  tearDown(() {
    demoSessionActive.value = false;
    productTourCompleted.value = false;
    activeSessionHasStartedCourse.value = false;
    suspendedAccountNotice.value = null;
    authErrorNotice.value = null;
  });

  group('Wave 6 — AppStrings EN Completeness & Locale Mechanics', () {
    test('supportedLocales, forCode, normalizeLocaleCode, and delegate support en', () async {
      expect(
        AppStrings.supportedLocales,
        containsAll(const [Locale('uz'), Locale('ru'), Locale('en')]),
      );
      expect(AppStrings.forCode('en'), same(AppStrings.en));
      expect(AppStrings.forCode('ru'), same(AppStrings.ru));
      expect(AppStrings.forCode('uz'), same(AppStrings.uz));
      expect(AppStrings.forCode('fr'), same(AppStrings.uz));

      expect(AppStrings.normalizeLocaleCode('en'), 'en');
      expect(AppStrings.normalizeLocaleCode('ru'), 'ru');
      expect(AppStrings.normalizeLocaleCode('uz'), 'uz');
      expect(AppStrings.normalizeLocaleCode(null), 'uz');
      expect(AppStrings.normalizeLocaleCode('de'), 'uz');

      expect(AppStrings.en.isEn, isTrue);
      expect(AppStrings.en.isRu, isFalse);
      expect(AppStrings.en.isUz, isFalse);
      expect(AppStrings.en.languageCode, 'en');
      expect(AppStrings.en.contentLanguageCode, 'uz');

      expect(AppStrings.delegate.isSupported(const Locale('en')), isTrue);
      expect(AppStrings.delegate.isSupported(const Locale('uz')), isTrue);
      expect(AppStrings.delegate.isSupported(const Locale('ru')), isTrue);
      expect(AppStrings.delegate.isSupported(const Locale('fr')), isFalse);

      final loaded = await AppStrings.delegate.load(const Locale('en'));
      expect(loaded, same(AppStrings.en));

      expect(
        AppStrings.en.pick(uz: 'UZ', ru: 'RU', en: 'EN'),
        'EN',
      );
    });

    test('every AppStrings.en getter/method is non-empty, distinct from UZ, and free of Uzbek diacritics', () {
      const allowedSharedWithUz = <String>{
        'brandTag',
        'navAiTutor',
        'tourStepCounter',
        'tourSlide1Chip1',
        'tourSlide3XpChip',
        'passwordPlaceholder',
        'registerEmailLabel',
        'dictionaryWordHint',
        'languageUz',
        'languageRu',
        'languageEn',
      };

      final enMap = _collectAllAppStrings(AppStrings.en);
      final uzMap = _collectAllAppStrings(AppStrings.uz);
      final uzbekDiacritics = RegExp(r'[öğıışçÖĞŞÇ]');

      expect(enMap.length, greaterThanOrEqualTo(330));

      for (final entry in enMap.entries) {
        final key = entry.key;
        final enValue = entry.value;
        final uzValue = uzMap[key]!;

        expect(
          enValue.trim(),
          isNotEmpty,
          reason: 'AppStrings.en.$key must not be empty',
        );

        if (!allowedSharedWithUz.contains(key)) {
          expect(
            enValue,
            isNot(equals(uzValue)),
            reason: 'AppStrings.en.$key fell back to Uzbek ("$uzValue")',
          );
        }

        // Strip intentional brand names & native language labels before checking
        // for Uzbek diacritics.
        final withoutBrandTokens = enValue
            .replaceAll('BilimYöl', '')
            .replaceAll('Yölçi', '')
            .replaceAll('Özbekça', '');
        expect(
          uzbekDiacritics.hasMatch(withoutBrandTokens),
          isFalse,
          reason:
              'AppStrings.en.$key contains leaked Uzbek characters: "$enValue"',
        );
      }

      expect(
        AppStrings.en.shortWeekdays,
        equals(const ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']),
      );
      expect(AppStrings.en.aiTutorQuickPrompts, hasLength(3));
      expect(
        AppStrings.en.aiTutorQuickPrompts,
        isNot(equals(AppStrings.uz.aiTutorQuickPrompts)),
      );
      expect(AppStrings.en.shortDateWithYear(15, 3, 2026), 'Mar 15, 2026');

      for (final score in const [10, 45, 70, 95]) {
        expect(
          AppStrings.en.masteryLabel(score),
          isNot(equals(AppStrings.uz.masteryLabel(score))),
        );
      }
      for (final subject in SubjectType.values) {
        expect(
          AppStrings.en.subjectBadgeLabel(subject),
          isNot(equals(AppStrings.uz.subjectBadgeLabel(subject))),
        );
      }
    });

    test('localizedCourseTitle & localizedCourseDescription return clean English for all 6 courses', () async {
      final courses = await InMemoryCourseRepository().getAllCourses();
      expect(courses, hasLength(6));

      final expectedTitles = <String, String>{
        'course_math_01': 'Mathematics',
        'course_eng_01': 'English',
        'course_computer_literacy_01': 'Computer Literacy',
        'course_logic': 'Logic',
        'course_physics_01': 'Physics',
        'course_turkish_01': 'Turkish',
      };

      for (final course in courses) {
        final enTitle = AppStrings.en.localizedCourseTitle(course);
        final enDesc = AppStrings.en.localizedCourseDescription(course);
        expect(enTitle, expectedTitles[course.id]);
        expect(enDesc.trim(), isNotEmpty);
        expect(enDesc, isNot(equals(course.description)));
        expect(enDesc, isNot(equals(course.descriptionRu)));
      }
    });

    test('LocalStorageService, AppSettingsNotifier, and NativeNotifications preserve en locale', () async {
      SharedPreferences.setMockInitialValues({});
      final storage = await LocalStorageService.load();

      await storage.setLocaleCode('en');
      expect(storage.getLocaleCodeSync(), 'en');
      expect(await storage.getLocaleCode(), 'en');

      final reloaded = await LocalStorageService.load();
      expect(reloaded.getLocaleCodeSync(), 'en');

      // In-memory fallback also preserves 'en'
      final fallback = LocalStorageService();
      await fallback.setLocaleCode('en');
      expect(await fallback.getLocaleCode(), 'en');

      // AppSettingsNotifier persists and exposes Locale('en')
      final container = ProviderContainer(
        overrides: [localStorageServiceProvider.overrideWithValue(reloaded)],
      );
      addTearDown(container.dispose);
      await container.read(appSettingsProvider.notifier).setLocale('en');
      final settings = container.read(appSettingsProvider);
      expect(settings.localeCode, 'en');
      expect(settings.locale, const Locale('en'));

      // Push notification locale normalization preserves 'en'
      expect(NativeNotifications.normalizedPushLocale('en'), 'en');
      expect(NativeNotifications.normalizedPushLocale('ru'), 'ru');
      expect(NativeNotifications.normalizedPushLocale('uz'), 'uz');
      expect(NativeNotifications.normalizedPushLocale('fr'), 'uz');
      expect(NativeNotifications.normalizedPushLocale(null), 'uz');
    });

    test('supporting EN helpers (auth, audio, FAQ, starter feedback, lesson submit, AI tutor) return English', () async {
      expect(
        suspendedAccountMessage(localeCode: 'en'),
        contains('suspended'),
      );
      expect(
        authErrorMessage(
          const AuthException('Invalid credentials', code: 'invalid_credentials'),
          strings: AppStrings.en,
        ),
        'Incorrect email or password.',
      );

      for (final code in LessonAudioErrorCode.values) {
        final msg = LessonAudioState(
          status: LessonAudioStatus.error,
          errorCode: code,
        ).localizedErrorMessage('en');
        expect(msg, isNotNull);
        expect(msg!.trim(), isNotEmpty);
        expect(
          msg,
          isNot(
            equals(
              LessonAudioState(
                status: LessonAudioStatus.error,
                errorCode: code,
              ).localizedErrorMessage('ru'),
            ),
          ),
        );
      }

      final starterFeedback = buildStarterFreeTextFeedback(
        questionId: 'q_lesson_eng_starter_quiz',
        rawAnswer: 'goodbye',
        uiLocale: 'en',
      );
      expect(starterFeedback, isNotNull);
      expect(starterFeedback!, contains('used when leaving'));
      final greetingFeedback = buildStarterFreeTextFeedback(
        questionId: 'q_lesson_eng_starter_quiz',
        rawAnswer: 'hello',
        uiLocale: 'en',
      );
      expect(greetingFeedback, isNotNull);
      expect(greetingFeedback!, contains('Good greeting'));

      // SubmitLessonAnswerUseCase EN fallbacks for wordMatch & sentenceOrder
      final learnerRepo = InMemoryLearnerRepository();
      final submitUseCase = SubmitLessonAnswerUseCase(learnerRepo);
      const wordMatchQ = Question(
        id: 'q_wm_en',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        text: 'Match words',
        options: [],
        correctIndex: 0,
        difficulty: QuestionDifficulty.easy,
        explanation: 'Explanation',
        mode: QuestionMode.wordMatch,
        matchPairs: [
          WordMatchPair(id: 'p1', left: 'hello', right: 'salom'),
          WordMatchPair(id: 'p2', left: 'book', right: 'kitob'),
        ],
      );
      final wmResult = await submitUseCase.execute(
        question: wordMatchQ,
        lessonId: 'lesson_test',
        matchedPairs: const {'p1': 'kitob'},
        uiLocale: 'en',
      );
      expect(wmResult.isCorrect, isFalse);
      expect(wmResult.explanation, contains('Match all pairs'));

      // Support FAQ EN coverage
      expect(supportFaqItems, hasLength(12));
      for (final item in supportFaqItems) {
        expect(item.questionFor('en').trim(), isNotEmpty);
        expect(item.answerFor('en').trim(), isNotEmpty);
        expect(item.questionFor('en'), isNot(equals(item.qUz)));
        expect(item.answerFor('en'), isNot(equals(item.aUz)));
      }
      final faqHits = filterSupportFaq(
        category: 'all',
        query: 'password',
        isRu: false,
        localeCode: 'en',
      );
      expect(faqHits, isNotEmpty);

      // AI Tutor services (Supabase error mapper + Demo deterministic tutor)
      expect(
        SupabaseAITutorService.mapHttpStatus(429, isRu: false, language: 'en')
            .message,
        contains('daily Yölçi AI request limit'),
      );
      final demoAi = DemoAITutorService();
      final explain = await demoAi.explainMistake(
        const AIExplanationRequest(
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          questionId: 'q_test',
          questionText: '2 + 2 = ?',
          selectedOption: '5',
          correctOption: '4',
          language: 'en',
        ),
      );
      expect(explain.title, isNotEmpty);
      expect(explain.explanation, contains('Your selected answer (5) is incorrect'));
      expect(explain.explanation, contains('Correct answer: 4'));

      final ask = await demoAi.askTutor(
        const AskTutorRequest(
          message: 'Explain linear functions',
          courseId: 'course_math_01',
          language: 'en',
        ),
      );
      expect(ask.answer.trim(), isNotEmpty);
    });
  });

  group('Wave 6 — Flutter EN Widget Tests', () {
    testWidgets('LoginScreen renders clean English and language toggle cycles uz -> ru -> en -> uz', (tester) async {
      SharedPreferences.setMockInitialValues({LocalStorageService.localeKey: 'en'});
      final storage = await LocalStorageService.load();
      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          initialAppSettingsProvider.overrideWithValue(
            const AppSettingsState(localeCode: 'en'),
          ),
        ],
      );
      addTearDown(container.dispose);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: Consumer(
            builder: (context, ref, _) {
              final settings = ref.watch(appSettingsProvider);
              return MaterialApp(
                theme: AppTheme.lightTheme,
                locale: settings.locale,
                supportedLocales: AppStrings.supportedLocales,
                localizationsDelegates: AppStrings.localizationsDelegates,
                home: const LoginScreen(),
              );
            },
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Welcome back!'), findsOneWidget);
      expect(find.text('Sign in'), findsOneWidget);
      expect(find.text('Forgot password?'), findsOneWidget);
      expect(find.text('Xuş kelibsiz!'), findsNothing);
      expect(find.text('Kiriş'), findsNothing);
      expect(find.byKey(const Key('login_language_toggle')), findsOneWidget);

      // Cycle en -> uz -> ru -> en
      await tester.tap(find.byKey(const Key('login_language_toggle')));
      await tester.pumpAndSettle();
      expect(container.read(appSettingsProvider).localeCode, 'uz');
      expect(find.text('Xuş kelibsiz!'), findsOneWidget);

      await tester.tap(find.byKey(const Key('login_language_toggle')));
      await tester.pumpAndSettle();
      expect(container.read(appSettingsProvider).localeCode, 'ru');
      expect(find.text('Добро пожаловать!'), findsOneWidget);

      await tester.tap(find.byKey(const Key('login_language_toggle')));
      await tester.pumpAndSettle();
      expect(container.read(appSettingsProvider).localeCode, 'en');
      expect(find.text('Welcome back!'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('CourseSelectionScreen renders all 6 courses in English including Physics', (tester) async {
      tester.view.physicalSize = const Size(430, 3200);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      SharedPreferences.setMockInitialValues({LocalStorageService.localeKey: 'en'});
      final storage = await LocalStorageService.load();
      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          initialAppSettingsProvider.overrideWithValue(
            const AppSettingsState(localeCode: 'en'),
          ),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          learnerRepositoryProvider.overrideWithValue(
            InMemoryLearnerRepository(storage: storage),
          ),
        ],
      );
      addTearDown(container.dispose);

      await container.read(courseStateNotifierProvider.notifier).init();
      await container.read(learnerStateNotifierProvider.notifier).loadProfile();

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('en'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            home: const CourseSelectionScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Subject catalog'), findsOneWidget);
      for (final enCourseTitle in const [
        'Mathematics',
        'English',
        'Computer Literacy',
        'Logic',
        'Physics',
        'Turkish',
      ]) {
        expect(find.text(enCourseTitle), findsAtLeastNWidgets(1));
      }

      for (final leakedUz in const [
        'Matematika',
        'Ingliz tili',
        'Kompyuter savodxonligi',
        'Mantiq',
        'Fizika',
        'Turk tili',
      ]) {
        expect(find.text(leakedUz), findsNothing);
      }
      expect(tester.takeException(), isNull);
    });

    testWidgets('ProfileScreen switches language to English and renders EN Delete Account dialog', (tester) async {
      SharedPreferences.setMockInitialValues({LocalStorageService.localeKey: 'uz'});
      final storage = await LocalStorageService.load();
      demoSessionActive.value = false;
      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          initialAppSettingsProvider.overrideWithValue(
            const AppSettingsState(localeCode: 'uz'),
          ),
          learnerRepositoryProvider.overrideWithValue(
            InMemoryLearnerRepository(storage: storage),
          ),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          signedInAccountProvider.overrideWithValue((
            id: 'user_en_profile',
            email: 'learner@bilimyol.uz',
          )),
          accountDeletionServiceProvider.overrideWithValue(
            _NoOpAccountDeletionService(),
          ),
        ],
      );
      addTearDown(container.dispose);
      await container.read(learnerStateNotifierProvider.notifier).loadProfile();

      final router = GoRouter(
        initialLocation: '/profile',
        routes: [
          GoRoute(path: '/profile', builder: (_, _) => const ProfileScreen()),
          GoRoute(
            path: '/login',
            builder: (_, _) => const Scaffold(body: Text('LOGIN')),
          ),
        ],
      );

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: Consumer(
            builder: (context, ref, _) {
              final settings = ref.watch(appSettingsProvider);
              return MaterialApp.router(
                theme: AppTheme.lightTheme,
                locale: settings.locale,
                supportedLocales: AppStrings.supportedLocales,
                localizationsDelegates: AppStrings.localizationsDelegates,
                routerConfig: router,
              );
            },
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Starts in UZ; scroll to language selector and switch to English
      final englishChip = find.widgetWithText(ChoiceChip, 'English');
      await tester.scrollUntilVisible(
        englishChip,
        250,
        scrollable: find.byType(Scrollable).first,
      );
      expect(englishChip, findsOneWidget);
      await tester.tap(englishChip);
      await tester.pumpAndSettle();

      expect(container.read(appSettingsProvider).localeCode, 'en');
      expect(await storage.getLocaleCode(), 'en');
      expect(find.text('My Profile'), findsOneWidget);
      expect(find.text('App language'), findsOneWidget);

      // Scroll to Delete Account button and open EN dialog
      final deleteBtn = find.byKey(const Key('delete_account_button'));
      await tester.scrollUntilVisible(
        deleteBtn,
        250,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('Delete account'), findsOneWidget);
      await tester.tap(deleteBtn);
      await tester.pumpAndSettle();

      expect(find.text('Permanently delete account'), findsOneWidget);
      expect(find.text('Delete account permanently'), findsOneWidget);
      expect(find.text('Cancel'), findsOneWidget);
      expect(find.text(AppStrings.en.deleteAccountCheckbox), findsOneWidget);
      expect(find.text('Hisobni butunlay öçiriş'), findsNothing);
      expect(tester.takeException(), isNull);
    });

    testWidgets('InteractiveLessonScreen shows 1-line Uzbek-body notice in EN and hides it in UZ', (tester) async {
      for (final localeCode in const ['en', 'uz']) {
        SharedPreferences.setMockInitialValues({
          LocalStorageService.localeKey: localeCode,
        });
        final storage = await LocalStorageService.load();
        final container = ProviderContainer(
          overrides: [
            localStorageServiceProvider.overrideWithValue(storage),
            initialAppSettingsProvider.overrideWithValue(
              AppSettingsState(localeCode: localeCode),
            ),
            courseRepositoryProvider.overrideWithValue(
              InMemoryCourseRepository(),
            ),
            lessonRepositoryProvider.overrideWithValue(
              InMemoryLessonRepository(),
            ),
            learnerRepositoryProvider.overrideWithValue(
              InMemoryLearnerRepository(storage: storage),
            ),
          ],
        );
        addTearDown(container.dispose);

        await container.read(courseStateNotifierProvider.notifier).init();
        await container
            .read(lessonSessionNotifierProvider.notifier)
            .startLesson('lesson_math_starter', uiLocale: localeCode);

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              locale: Locale(localeCode),
              supportedLocales: AppStrings.supportedLocales,
              localizationsDelegates: AppStrings.localizationsDelegates,
              home: const InteractiveLessonScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        if (localeCode == 'en') {
          expect(
            find.byKey(const Key('lesson_body_language_notice')),
            findsOneWidget,
          );
          expect(
            find.text(AppStrings.en.lessonBodyLanguageNotice),
            findsOneWidget,
          );
          expect(find.textContaining('Step 1 /'), findsOneWidget);
          expect(find.text('Next step'), findsOneWidget);
          expect(find.text('Keyingi qadam'), findsNothing);
        } else {
          expect(
            find.byKey(const Key('lesson_body_language_notice')),
            findsNothing,
          );
          expect(find.text('Keyingi qadam'), findsOneWidget);
        }
        expect(tester.takeException(), isNull);
      }
    });

    testWidgets('WelcomeScreen and SupportScreen render clean English without errors', (tester) async {
      SharedPreferences.setMockInitialValues({LocalStorageService.localeKey: 'en'});
      final storage = await LocalStorageService.load();
      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          initialAppSettingsProvider.overrideWithValue(
            const AppSettingsState(localeCode: 'en'),
          ),
        ],
      );
      addTearDown(container.dispose);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('en'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            home: const WelcomeScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Know where to start.'), findsOneWidget);
      expect(find.text('Next'), findsOneWidget);
      expect(tester.takeException(), isNull);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('en'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            home: const SupportScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Help & Support'), findsOneWidget);
      expect(find.text('How can we help you?'), findsOneWidget);
      expect(find.text('FAQ (12)'), findsOneWidget);
      expect(find.text('New ticket'), findsOneWidget);
      expect(find.text('My tickets'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    test('EN regression checks: AI tutor EN fallbacks, placement null-difficulty notice, and device session labels', () async {
      // 1. SupabaseAITutorService.parseExplainMistakeResponse must not corrupt EN fallbacks (short -> şort)
      final parsedEn = SupabaseAITutorService.parseExplainMistakeResponse(
        const <String, dynamic>{},
        const AIExplanationRequest(
          courseId: 'course_math_01',
          skillId: 'skill_math_algebra',
          questionId: 'q_1',
          questionText: '2 + 2 = ?',
          selectedOption: '5',
          correctOption: '4',
          language: 'en',
        ),
      );
      expect(parsedEn.title, 'Mistake review');
      expect(
        parsedEn.suggestedAction,
        'Let’s reinforce this topic with a short practice exercise.',
      );
      expect(parsedEn.suggestedAction, isNot(contains('şort')));

      // 2. PlacementStateNotifier.loadQuestions null-difficulty notice localized in EN and RU
      for (final entry in const [
        ('en', 'Could not determine question difficulty.'),
        ('ru', 'Не удалось определить сложность вопроса.'),
      ]) {
        SharedPreferences.setMockInitialValues({
          LocalStorageService.localeKey: entry.$1,
        });
        final storage = await LocalStorageService.load();
        final container = ProviderContainer(
          overrides: [
            localStorageServiceProvider.overrideWithValue(storage),
            initialAppSettingsProvider.overrideWithValue(
              AppSettingsState(localeCode: entry.$1),
            ),
            courseRepositoryProvider.overrideWithValue(
              _NullDifficultyCourseRepo(),
            ),
            learnerRepositoryProvider.overrideWithValue(
              InMemoryLearnerRepository(storage: storage),
            ),
          ],
        );
        addTearDown(container.dispose);

        await container
            .read(placementStateNotifierProvider.notifier)
            .loadQuestions('course_math_01');
        expect(
          container.read(placementStateNotifierProvider).notice,
          contains(entry.$2),
        );
      }

      // 3. DeviceSession labels localized for EN/RU while preserving UZ default displayLabel
      final now = DateTime.now();
      final appSession = DeviceSession(
        id: 'app_1',
        createdAt: now,
        lastActiveAt: now,
        userAgent: 'Dart/3.6 (dart:io)',
        client: 'android',
        isCurrent: true,
      );
      final unknownSession = DeviceSession(
        id: 'unk_1',
        createdAt: now,
        lastActiveAt: now,
        userAgent: '',
        client: 'web',
        isCurrent: false,
      );
      final unknownBrowserSession = DeviceSession(
        id: 'unk_b',
        createdAt: now,
        lastActiveAt: now,
        userAgent: 'CustomAgent/1.0',
        client: 'web',
        isCurrent: false,
      );
      expect(appSession.displayLabel, 'BilimYöl ilova');
      expect(appSession.localizedDisplayLabel(AppStrings.en), 'BilimYöl app');
      expect(
        appSession.localizedDisplayLabel(AppStrings.ru),
        'Приложение BilimYöl',
      );
      expect(
        unknownSession.localizedDisplayLabel(AppStrings.en),
        'Unknown device',
      );
      expect(
        unknownBrowserSession.localizedDisplayLabel(AppStrings.en),
        'Unknown browser',
      );

      // 4. Synchronous Riverpod listener (e.g. NativeNotifications.refresh) sees 'en'
      // immediately upon setLocale('en'), even before SharedPreferences pre-hydration.
      SharedPreferences.setMockInitialValues({
        LocalStorageService.localeKey: 'uz',
      });
      final coldStorage = LocalStorageService();
      final coldContainer = ProviderContainer(
        overrides: [localStorageServiceProvider.overrideWithValue(coldStorage)],
      );
      addTearDown(coldContainer.dispose);
      Future<String>? observedFromListener;
      coldContainer.listen<AppSettingsState>(appSettingsProvider, (prev, next) {
        if (prev?.localeCode != next.localeCode) {
          observedFromListener = coldStorage.getLocaleCode();
        }
      });
      await coldContainer.read(appSettingsProvider.notifier).setLocale('en');
      expect(observedFromListener, isNotNull);
      expect(await observedFromListener, 'en');
    });

    testWidgets('360x640 @ 2.0x EN overflow & localization sweep across all core, roadmap, lesson, and modal screens', (tester) async {
      Future<ProviderContainer> makeContainer({
        String courseId = 'course_math_01',
        List<Override> extra = const [],
      }) async {
        SharedPreferences.setMockInitialValues({
          LocalStorageService.localeKey: 'en',
        });
        final storage = await LocalStorageService.load();
        demoSessionActive.value = true;
        final container = ProviderContainer(
          overrides: [
            localStorageServiceProvider.overrideWithValue(storage),
            initialAppSettingsProvider.overrideWithValue(
              const AppSettingsState(localeCode: 'en'),
            ),
            courseRepositoryProvider.overrideWithValue(
              InMemoryCourseRepository(),
            ),
            lessonRepositoryProvider.overrideWithValue(
              InMemoryLessonRepository(),
            ),
            learnerRepositoryProvider.overrideWithValue(
              InMemoryLearnerRepository(storage: storage),
            ),
            ...extra,
          ],
        );
        await container.read(courseStateNotifierProvider.notifier).init();
        await container.read(learnerStateNotifierProvider.notifier).loadProfile();
        await container
            .read(courseStateNotifierProvider.notifier)
            .selectCourse(courseId);
        await container
            .read(roadmapStateNotifierProvider.notifier)
            .loadRoadmap(courseId);
        return container;
      }

      Future<List<String>> pumpAt360x2({
        required ProviderContainer container,
        required Widget home,
        Future<void> Function()? afterPump,
      }) async {
        final errors = <String>[];
        final prev = FlutterError.onError;
        FlutterError.onError = (d) => errors.add(d.exceptionAsString());
        tester.view.physicalSize = const Size(360, 640);
        tester.view.devicePixelRatio = 1.0;
        try {
          await tester.pumpWidget(
            UncontrolledProviderScope(
              container: container,
              child: MaterialApp(
                theme: AppTheme.lightTheme,
                locale: const Locale('en'),
                supportedLocales: AppStrings.supportedLocales,
                localizationsDelegates: AppStrings.localizationsDelegates,
                builder: (context, child) => MediaQuery(
                  data: MediaQuery.of(context).copyWith(
                    textScaler: const TextScaler.linear(2.0),
                  ),
                  child: child!,
                ),
                home: home,
              ),
            ),
          );
          await tester.pumpAndSettle();
          if (afterPump != null) {
            await afterPump();
            await tester.pumpAndSettle();
          }
          final ex = tester.takeException();
          if (ex != null) errors.add(ex.toString());
        } finally {
          FlutterError.onError = prev;
          tester.view.resetPhysicalSize();
          tester.view.resetDevicePixelRatio();
        }
        return errors;
      }

      final failures = <String>[];

      // 1. Auth & Core screens at 360x640 @ 2.0x EN
      final cCore = await makeContainer();
      addTearDown(cCore.dispose);
      for (final (name, widget) in [
        ('LoginScreen', const LoginScreen()),
        ('RegisterScreen', const RegisterScreen()),
        ('ForgotPasswordScreen', const ForgotPasswordScreen()),
        ('ResetPasswordScreen', const ResetPasswordScreen()),
        ('WelcomeScreen', const WelcomeScreen()),
        ('CourseSelectionScreen', const CourseSelectionScreen()),
        ('DashboardScreen', const DashboardScreen()),
        ('OnboardingScreen', const OnboardingScreen()),
        ('KnowledgeMapScreen', const KnowledgeMapScreen()),
        ('ProgressScreen', const ProgressScreen()),
        ('ProfileScreen', const ProfileScreen()),
        ('AITutorScreen', const AITutorScreen()),
        ('SupportScreen', const SupportScreen()),
        ('GroupAssignmentsScreen', const GroupAssignmentsScreen()),
      ]) {
        final errs = await pumpAt360x2(container: cCore, home: widget);
        if (errs.isNotEmpty) failures.add('$name: ${errs.join(" | ")}');
      }

      // 2. All 6 Roadmap tracks at 360x640 @ 2.0x EN (including Turkish SRS hub)
      await tester.runAsync(
        () => FlashcardsCatalog.loadForCourse('course_turkish_01'),
      );
      for (final courseId in const [
        'course_math_01',
        'course_eng_01',
        'course_physics_01',
        'course_turkish_01',
        'course_computer_literacy_01',
        'course_logic',
      ]) {
        final cRoad = await makeContainer(courseId: courseId);
        addTearDown(cRoad.dispose);
        final errs = await pumpAt360x2(
          container: cRoad,
          home: const RoadmapScreen(),
        );
        if (errs.isNotEmpty) {
          failures.add('RoadmapScreen ($courseId): ${errs.join(" | ")}');
        }
      }

      // 3. PlacementTestScreen at 360x640 @ 2.0x EN
      final cPlace = await makeContainer(courseId: 'course_math_01');
      addTearDown(cPlace.dispose);
      await cPlace
          .read(placementStateNotifierProvider.notifier)
          .loadQuestions('course_math_01');
      final placeErrs = await pumpAt360x2(
        container: cPlace,
        home: const PlacementTestScreen(),
      );
      if (placeErrs.isNotEmpty) {
        failures.add('PlacementTestScreen: ${placeErrs.join(" | ")}');
      }

      // 4. InteractiveLessonScreen for all 6 courses + Physics prev/next tooltips
      final courseRepo = InMemoryCourseRepository();
      for (final courseId in const [
        'course_math_01',
        'course_eng_01',
        'course_computer_literacy_01',
        'course_logic',
        'course_physics_01',
        'course_turkish_01',
      ]) {
        final course = await courseRepo.getCourseById(courseId);
        final lessonId = course!.starterLessonId ?? course.lessons.first;
        final cLesson = await makeContainer(courseId: courseId);
        addTearDown(cLesson.dispose);
        await cLesson
            .read(lessonSessionNotifierProvider.notifier)
            .startLesson(lessonId, uiLocale: 'en');
        final errs = await pumpAt360x2(
          container: cLesson,
          home: const InteractiveLessonScreen(),
          afterPump: courseId == 'course_physics_01'
              ? () async {
                  final prevBtn = tester.widget<IconButton>(
                    find.byKey(const Key('computer_previous_lesson')),
                  );
                  final nextBtn = tester.widget<IconButton>(
                    find.byKey(const Key('computer_next_lesson')),
                  );
                  if (prevBtn.tooltip != 'Previous lesson') {
                    failures.add('Physics prev tooltip: ${prevBtn.tooltip}');
                  }
                  if (nextBtn.tooltip != 'Next lesson') {
                    failures.add('Physics next tooltip: ${nextBtn.tooltip}');
                  }
                }
              : null,
        );
        if (errs.isNotEmpty) {
          failures.add('InteractiveLessonScreen ($courseId): ${errs.join(" | ")}');
        }
      }

      // 5. DeviceSessionsScreen at 360x640 @ 2.0x EN with localized device labels
      final now = DateTime.now();
      final cDev = await makeContainer(
        extra: [
          deviceSessionsServiceProvider.overrideWithValue(
            _FakeDeviceSessionsService([
              DeviceSession(
                id: 's1',
                createdAt: now,
                lastActiveAt: now,
                userAgent: 'Dart/3.6 (dart:io)',
                client: 'android',
                isCurrent: true,
              ),
              DeviceSession(
                id: 's2',
                createdAt: now,
                lastActiveAt: now,
                userAgent: '',
                client: 'web',
                isCurrent: false,
              ),
            ]),
          ),
        ],
      );
      addTearDown(cDev.dispose);
      final devErrs = await pumpAt360x2(
        container: cDev,
        home: const DeviceSessionsScreen(),
        afterPump: () async {
          if (find.text('BilimYöl app').evaluate().isEmpty) {
            failures.add('DeviceSessionsScreen missing EN label: BilimYöl app');
          }
          if (find.text('BilimYöl ilova').evaluate().isNotEmpty) {
            failures.add('DeviceSessionsScreen leaked UZ label: BilimYöl ilova');
          }
          await tester.scrollUntilVisible(
            find.text('Unknown device'),
            200,
            scrollable: find.byType(Scrollable).first,
          );
          if (find.text('Unknown device').evaluate().isEmpty) {
            failures.add('DeviceSessionsScreen missing EN label: Unknown device');
          }
          if (find.text('Noma’lum qurilma').evaluate().isNotEmpty) {
            failures.add(
              'DeviceSessionsScreen leaked UZ label: Noma’lum qurilma',
            );
          }
        },
      );
      if (devErrs.isNotEmpty) {
        failures.add('DeviceSessionsScreen: ${devErrs.join(" | ")}');
      }

      // 6. FlashcardDeckWidget, TurkishDomainPill & ReinforcementSheet at 360x640 @ 2.0x EN
      final widgetErrs = await pumpAt360x2(
        container: cCore,
        home: const Scaffold(
          body: SingleChildScrollView(
            child: Column(
              children: [
                TurkishDomainPill(
                  domain: 'speaking',
                  isRu: false,
                  localeCode: 'en',
                ),
                FlashcardDeckWidget(
                  flashcards: [
                    LessonFlashcard(
                      id: 'fc_en_1',
                      front: 'apple',
                      backUz: 'olma',
                      backRu: 'яблоко',
                      example: 'I eat an apple.',
                    ),
                  ],
                  uiLocale: 'en',
                ),
              ],
            ),
          ),
        ),
      );
      if (widgetErrs.isNotEmpty) {
        failures.add('FlashcardDeckWidget/Turkish: ${widgetErrs.join(" | ")}');
      }

      const reinfQ = Question(
        id: 'q_reinf_en',
        courseId: 'course_math_01',
        skillId: 'skill_math_algebra',
        text: '2 + 2 = ?',
        options: ['3', '4', '5'],
        correctIndex: 1,
        difficulty: QuestionDifficulty.easy,
        explanation: '2 + 2 = 4',
      );
      final reinfErrs = await pumpAt360x2(
        container: cCore,
        home: Scaffold(
          body: ReinforcementSheet(
            question: reinfQ,
            onSubmit: (_) async => const ReinforcementResult(
              isCorrect: true,
              oldScore: 40,
              newScore: 70,
              xpAwarded: 15,
              explanation: '2 + 2 = 4',
              updatedRoadmap: LearningPath(
                id: 'lp_en',
                courseId: 'course_math_01',
                title: 'Path',
                nodes: [],
                activeNodeId: '',
                updatedAt: 0,
              ),
            ),
            onGoToDashboard: () {},
          ),
        ),
      );
      if (reinfErrs.isNotEmpty) {
        failures.add('ReinforcementSheet: ${reinfErrs.join(" | ")}');
      }

      expect(failures, isEmpty, reason: failures.join('\n\n'));
    });
  });
}
