import * as supabaseModule from '../config/supabase';
import { notifySessionHeartbeatCompleted } from '@/core/runtime/sessionReset';

interface TrackingSession {
  sessionId: string;
  courseId: string;
  lessonId: string | null;
  timer: number;
}

class ActiveLearningTracker {
  private tracking: TrackingSession | null = null;
  private lastActivity = 0;
  private inFlightHeartbeat: Promise<void> | null = null;
  private inFlightSessionId: string | null = null;
  private pendingFlushSessionId: string | null = null;

  private recordInteraction = () => {
    this.lastActivity = Date.now();
  };

  private handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden' && this.tracking) {
      const snapshot = { ...this.tracking };
      void this.sendHeartbeat(true, snapshot);
    }
  };

  private handlePageExit = () => {
    if (this.tracking) {
      const snapshot = { ...this.tracking };
      void this.sendHeartbeat(true, snapshot);
    }
  };

  private readonly activityEvents = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'focus'] as const;

  start(courseId: string): void {
    this.stop();
    this.recordInteraction();
    for (const event of this.activityEvents) {
      window.addEventListener(event, this.recordInteraction, { passive: true });
    }
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('pagehide', this.handlePageExit);
    window.addEventListener('beforeunload', this.handlePageExit);
    this.tracking = {
      sessionId: crypto.randomUUID(),
      courseId,
      lessonId: null,
      timer: window.setInterval(() => void this.sendHeartbeat(), 25_000),
    };
    void this.sendHeartbeat();
  }

  setLesson(lessonId: string | null): void {
    if (this.tracking) this.tracking.lessonId = lessonId;
  }

  stop(): void {
    const tracking = this.tracking;
    if (!tracking) return;
    const snapshot = { ...tracking };
    window.clearInterval(tracking.timer);
    for (const event of this.activityEvents) window.removeEventListener(event, this.recordInteraction);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('pagehide', this.handlePageExit);
    window.removeEventListener('beforeunload', this.handlePageExit);
    this.tracking = null;
    void this.sendHeartbeat(true, snapshot);
  }

  private sendHeartbeat(flush = false, trackingSnapshot = this.tracking): Promise<void> {
    const tracking = trackingSnapshot;
    if (!tracking || Date.now() - this.lastActivity > 120_000) return Promise.resolve();
    if (!flush) {
      if (
        (this.inFlightHeartbeat && this.inFlightSessionId === tracking.sessionId) ||
        document.hidden ||
        !document.hasFocus()
      ) {
        return Promise.resolve();
      }
    } else {
      if (this.pendingFlushSessionId === tracking.sessionId) {
        return this.inFlightHeartbeat ?? Promise.resolve();
      }
      this.pendingFlushSessionId = tracking.sessionId;
    }

    const previous = this.inFlightHeartbeat;
    const run = (async () => {
      if (previous) {
        await previous.catch(() => {});
      }
      await this.dispatchHeartbeat(tracking, flush);
    })().finally(() => {
      if (this.inFlightHeartbeat === run) {
        this.inFlightHeartbeat = null;
        this.inFlightSessionId = null;
      }
      if (flush && this.pendingFlushSessionId === tracking.sessionId) {
        this.pendingFlushSessionId = null;
      }
    });

    this.inFlightHeartbeat = run;
    this.inFlightSessionId = tracking.sessionId;
    return run;
  }

  private async dispatchHeartbeat(tracking: TrackingSession, flush: boolean): Promise<void> {
    try {
      const client = supabaseModule.supabase ?? (await supabaseModule.ensureSupabaseClient());
      const { data: { session } } = await client.auth.getSession();
      if (!session) return;
      if (!flush && this.tracking && this.tracking.sessionId !== tracking.sessionId) return;
      const { data: heartbeatData, error: heartbeatError } = await client.rpc(
        'record_session_heartbeat',
        {
          p_session_id: tracking.sessionId,
          p_course_id: tracking.courseId,
          p_lesson_id: tracking.lessonId,
          p_platform: 'web',
        },
      );
      if (!heartbeatError) {
        notifySessionHeartbeatCompleted(heartbeatData);
      }
    } catch {
      // Background telemetry does not interrupt a lesson.
    }
  }
}

export const activeLearningTracker = new ActiveLearningTracker();
