export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type GenericTable<Row extends Record<string, unknown>> = {
  Row: Row;
  Insert: Partial<Row> & Record<string, unknown>;
  Update: Partial<Row> & Record<string, unknown>;
  Relationships: [];
};

export interface Database {
  public: {
    Tables: {
      profiles: GenericTable<{
        id: string;
        email: string;
        first_name: string | null;
        last_name: string | null;
        display_name: string | null;
        avatar_url: string | null;
        role: 'student' | 'admin';
        created_at: string;
        updated_at: string;
      }>;
      courses: GenericTable<{
        id: string;
        title: string;
        title_ru: string | null;
        subject: string | null;
        description: string | null;
        description_ru: string | null;
        icon_name: string | null;
        primary_color_hex: string | null;
        secondary_color_hex: string | null;
        starter_lesson_id: string | null;
        foundation_lesson_ids: string[] | null;
        total_students_estimate: number | null;
        is_active: boolean | null;
        is_published: boolean | null;
        is_archived: boolean | null;
        created_at: string;
        updated_at: string | null;
      }>;
      skills: GenericTable<{
        id: string;
        course_id: string;
        name: string;
        name_ru: string | null;
        code: string | null;
        description: string | null;
        description_ru: string | null;
        order_index: number | null;
        icon_name: string | null;
        is_archived: boolean | null;
        created_at: string | null;
      }>;
      lessons: GenericTable<{
        id: string;
        course_id: string;
        skill_id: string;
        title: string;
        title_ru: string | null;
        summary: string | null;
        summary_ru: string | null;
        estimated_minutes: number | null;
        steps: Json;
        questions: Json | null;
        reinforcement_exercise: Json | null;
        alternate_exercise: Json | null;
        is_published: boolean | null;
        is_archived: boolean | null;
        is_locked: boolean | null;
        requires_mastery: boolean | null;
        created_at: string | null;
        updated_at: string | null;
      }>;
      questions: GenericTable<{
        id: string;
        course_id: string;
        skill_id: string;
        skill_domain: string | null;
        cefr_level: string | null;
        topic: string | null;
        question_type: string | null;
        evaluation_mode: string | null;
        text: string;
        text_ru: string | null;
        context_snippet: string | null;
        context_snippet_ru: string | null;
        options: string[] | null;
        options_ru: string[] | null;
        correct_index: number | null;
        accepted_answers: string[] | null;
        match_pairs: Json | null;
        ordered_tokens: string[] | null;
        rubric_criteria: Json | null;
        sample_response: string | null;
        blank_template: string | null;
        sentence_with_error: string | null;
        dialogue_context: string[] | null;
        dialogue_context_ru: string[] | null;
        media: Json | null;
        difficulty: string | null;
        explanation: string | null;
        explanation_ru: string | null;
        wrong_feedback: string | null;
        wrong_feedback_ru: string | null;
        mistake_feedback_by_option: Json | null;
        formula_latex: string | null;
        audio_sim_text: string | null;
        audio_sim_speaker: string | null;
        is_placement: boolean | null;
        is_curated: boolean | null;
        is_archived: boolean | null;
        created_at: string | null;
      }>;
      roadmap_nodes: GenericTable<{
        id: string;
        course_id: string;
        skill_id: string;
        title: string;
        title_ru: string | null;
        description: string | null;
        description_ru: string | null;
        prerequisites: string[] | Json | null;
        required_score: number | null;
        target_lesson_id: string;
        estimated_minutes: number | null;
        order_index: number | null;
        cefr_level: string | null;
        module_id: string | null;
        unit_id: string | null;
        node_kind: string | null;
        can_do_objective: string | null;
        can_do_objective_ru: string | null;
        is_active: boolean | null;
        is_archived: boolean | null;
        is_optional: boolean | null;
      }>;
      learner_profiles: GenericTable<{
        user_id: string;
        selected_course_id: string | null;
        goal: string | null;
        daily_minutes: number | null;
        initial_level: string | null;
        course_levels: Record<string, string> | null;
        course_learning_plans: Record<
          string,
          {
            goal: string;
            daily_minutes: number;
            initial_level: string;
          }
        > | null;
        flashcard_srs_by_course: Record<string, Record<string, unknown>> | null;
        placement_score_by_course: Record<string, number> | null;
        placement_cefr_by_course: Record<string, string> | null;
        placement_skill_scores_by_course: Record<string, unknown> | null;
        created_at: string | null;
        updated_at: string | null;
      }>;
      learner_skill_scores: GenericTable<{
        id?: string;
        user_id: string;
        course_id: string;
        skill_id: string;
        score: number;
        mastery_level: 'needs_reinforcement' | 'developing' | 'mastered';
        is_weakest_focus: boolean;
        attempt_count?: number | null;
        confidence?: number | string | null;
        last_updated: string;
      }>;
      lesson_progress: GenericTable<{
        id?: string;
        user_id: string;
        course_id?: string | null;
        lesson_id: string;
        status: string;
        completed_at?: string | null;
        updated_at?: string | null;
      }>;
      reinforcement_attempts: GenericTable<{
        id?: string;
        user_id: string;
        course_id?: string | null;
        skill_id?: string | null;
        reinforcement_node_id: string;
        question_id?: string | null;
        is_correct: boolean;
        before_score?: number | null;
        after_score?: number | null;
        xp_awarded?: number | null;
        created_at?: string | null;
      }>;
      gamification_profiles: GenericTable<{
        user_id: string;
        xp: number;
        streak_days: number;
        last_activity_date: string | null;
        updated_at?: string | null;
      }>;
      daily_learning_stats: GenericTable<{
        user_id: string;
        activity_date: string;
        active_seconds: number | null;
        xp_earned: number | null;
        lessons_completed: number | null;
        questions_answered: number | null;
        correct_answers: number | null;
        accuracy_percent: number | null;
      }>;
      answer_attempts: GenericTable<{
        id: string;
        user_id: string;
        course_id: string;
        skill_id: string;
        lesson_id: string;
        question_id: string;
        selected_index: number;
        selected_answer: string;
        is_correct: boolean;
        idempotency_key: string | null;
        created_at: string;
      }>;
      user_preferences: GenericTable<{
        user_id: string;
        notifications_enabled: boolean | null;
        updated_at?: string | null;
      }>;
      ai_recommendations: GenericTable<{
        id: string;
        user_id: string;
        course_id: string | null;
        recommendation_type: string | null;
        content: Json | null;
        created_at: string | null;
      }>;
    };
    Views: {
      learner_courses: Database['public']['Tables']['courses'];
      learner_lessons: GenericTable<{
        id: string;
        course_id: string;
        skill_id: string;
        title: string;
        title_ru: string | null;
        summary: string | null;
        summary_ru: string | null;
        estimated_minutes: number | null;
        steps: Json;
        questions: Json | null;
        reinforcement_exercise: Json | null;
        alternate_exercise: Json | null;
        is_published: boolean | null;
        is_archived: boolean | null;
        is_locked: boolean | null;
        requires_mastery: boolean | null;
        created_at: string | null;
        updated_at: string | null;
      }>;
      learner_questions: GenericTable<{
        id: string;
        course_id: string;
        skill_id: string;
        skill_domain: string | null;
        cefr_level: string | null;
        topic: string | null;
        question_type: string | null;
        evaluation_mode: string | null;
        text: string;
        text_ru: string | null;
        context_snippet: string | null;
        context_snippet_ru: string | null;
        options: string[] | null;
        options_ru: string[] | null;
        match_pairs: Json | null;
        ordered_tokens: string[] | null;
        rubric_criteria: Json | null;
        sample_response: string | null;
        blank_template: string | null;
        sentence_with_error: string | null;
        dialogue_context: string[] | null;
        dialogue_context_ru: string[] | null;
        media: Json | null;
        difficulty: string | null;
        formula_latex: string | null;
        audio_sim_text: string | null;
        audio_sim_speaker: string | null;
        is_placement: boolean | null;
        created_at: string | null;
      }>;
      learner_generated_lessons: Database['public']['Tables']['lessons'];
      admin_lessons: Database['public']['Tables']['lessons'];
      admin_questions: Database['public']['Tables']['questions'];
    };
    Functions: {
      submit_answer_attempt: {
        Args: {
          p_user_id: string;
          p_course_id: string;
          p_skill_id: string;
          p_lesson_id: string;
          p_question_id: string;
          p_selected_index: number;
          p_selected_text?: string | null;
          p_idempotency_key?: string | null;
        };
        Returns: Record<string, unknown>;
      };
      submit_ai_practice_attempt: {
        Args: {
          p_item_id?: string;
          p_practice_item_id?: string;
          p_selected_index: number;
          p_selected_text?: string | null;
          p_language?: string | null;
        };
        Returns: Record<string, unknown>;
      };
      complete_lesson: {
        Args: { p_lesson_id: string; p_course_id: string };
        Returns: Record<string, unknown>;
      };
      complete_reinforcement: {
        Args: {
          p_reinforcement_node_id: string;
          p_course_id: string;
          p_skill_id: string;
          p_question_id: string;
          p_xp_awarded?: number;
        };
        Returns: Record<string, unknown>;
      };
      get_mistake_feedback: {
        Args: { p_course_id: string; p_skill_id: string; p_question_id: string };
        Returns: Record<string, unknown>;
      };
      advance_placement: {
        Args: {
          p_course_id: string;
          p_session_id?: string | null;
          p_question_id?: string | null;
          p_selected_index?: number | null;
          p_restart?: boolean;
        };
        Returns: Record<string, unknown>;
      };
      save_placement_attempt: {
        Args: Record<string, unknown>;
        Returns: Record<string, unknown>;
      };
      evaluate_placement_answer: {
        Args: Record<string, unknown>;
        Returns: Record<string, unknown>;
      };
      save_course_learning_plan: {
        Args: {
          p_course_id: string;
          p_goal: string;
          p_daily_minutes: number;
          p_level: string;
        };
        Returns: undefined;
      };
      recalculate_skill_scores: {
        Args: { p_course_id: string };
        Returns: Record<string, unknown>;
      };
      award_xp: {
        Args: { p_amount: number; p_action_key: string };
        Returns: Record<string, unknown>;
      };
      record_learning_activity: {
        Args: { p_activity_date?: string | null };
        Returns: Record<string, unknown>;
      };
      get_math_progression: {
        Args: Record<string, never>;
        Returns: Array<Record<string, unknown>>;
      };
      record_session_heartbeat: {
        Args: {
          p_session_id: string;
          p_course_id?: string | null;
          p_lesson_id?: string | null;
          p_platform?: string;
        };
        Returns: Record<string, unknown>;
      };
      set_learning_reminders: {
        Args: { p_enabled: boolean };
        Returns: boolean;
      };
      admin_save_lesson: {
        Args: { p_lesson: Json };
        Returns: Record<string, unknown>;
      };
      admin_save_question: {
        Args: { p_question: Json };
        Returns: Record<string, unknown>;
      };
      admin_update_user_role: {
        Args: { p_user_id: string; p_role: string };
        Returns: Record<string, unknown>;
      };
      admin_archive_course: {
        Args: { p_course_id: string; p_archived?: boolean };
        Returns: Record<string, unknown>;
      };
      admin_archive_skill: {
        Args: { p_skill_id: string; p_archived?: boolean };
        Returns: Record<string, unknown>;
      };
      admin_archive_question: {
        Args: { p_question_id: string; p_archived?: boolean };
        Returns: Record<string, unknown>;
      };
      admin_archive_lesson: {
        Args: { p_lesson_id: string; p_archived?: boolean };
        Returns: Record<string, unknown>;
      };
      get_completed_roadmap_node_ids: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
      unlocked_math_lesson_ids_arr: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
      get_app_client_config: {
        Args: { p_platform: string };
        Returns: Record<string, unknown> | null;
      };
      get_schema_contract_status: {
        Args: Record<PropertyKey, never>;
        Returns: Record<string, unknown>;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
