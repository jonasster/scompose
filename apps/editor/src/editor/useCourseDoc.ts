import { useCallback, useEffect, useRef, useState } from 'react';
import { produce } from 'immer';
import type { Course } from '@scomposer/schema';
import { api, ApiError, type CourseRole } from '../api';

export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'error' | 'conflict';

/** The editor renews its edit lock this often (the server lets it lapse after 60 s). */
const HEARTBEAT_MS = 20_000;

const HISTORY_LIMIT = 100;
const COALESCE_MS = 700;
const AUTOSAVE_MS = 1000;

/**
 * Loads a course document and keeps it in sync with the server:
 * immer-based updates, undo/redo, debounced autosave with optimistic concurrency.
 */
export function useCourseDoc(courseId: string) {
  const [doc, setDoc] = useState<Course | null>(null);
  const [role, setRole] = useState<CourseRole>('viewer');
  const [status, setStatus] = useState<SaveStatus>('saved');
  const [loadError, setLoadError] = useState<string | null>(null);
  /** someone else is editing: this editor is read-only until they leave or it takes over */
  const [lockedBy, setLockedBy] = useState<string | null>(null);
  /** the lock is held by the same author in another tab or window */
  const [lockedBySelf, setLockedBySelf] = useState(false);
  const lockedRef = useRef<string | null>(null);
  const [, force] = useState(0);

  const revision = useRef(0);
  const past = useRef<Course[]>([]);
  const future = useRef<Course[]>([]);
  const lastEdit = useRef<{ key: string; at: number } | null>(null);
  const saving = useRef(false);
  const pending = useRef<Course | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<Course | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .course(courseId)
      .then((r) => {
        if (cancelled) return;
        revision.current = r.revision;
        latest.current = r.doc;
        setDoc(r.doc);
        setRole(r.role);
      })
      .catch((e) => !cancelled && setLoadError(e.message));
    return () => {
      cancelled = true;
    };
  }, [courseId]);

  /** Replaces the document with the server's (after a restore, or when the lock comes back). */
  const replace = useCallback((next: Course, rev: number) => {
    if (timer.current) clearTimeout(timer.current);
    revision.current = rev;
    latest.current = next;
    pending.current = null;
    past.current = [];
    future.current = [];
    lastEdit.current = null;
    setDoc(next);
    setStatus('saved');
  }, []);

  const reload = useCallback(async () => {
    const r = await api.course(courseId);
    replace(r.doc, r.revision);
  }, [courseId, replace]);

  // Edit lock: take it when the editor opens, renew it, and release it when the page closes.
  const canWrite = role !== 'viewer' && !!doc;
  const heartbeat = useCallback(
    async (force = false) => {
      try {
        await api.lock(courseId, force);
        const was = lockedRef.current;
        lockedRef.current = null;
        setLockedBy(null);
        if (was || force) await reload(); // someone else may have changed the course meanwhile
      } catch (e) {
        if (!(e instanceof ApiError) || e.status !== 423) return;
        const first = !lockedRef.current;
        lockedRef.current = e.body?.lockedBy ?? '?';
        setLockedBy(lockedRef.current);
        setLockedBySelf(!!e.body?.sameUser);
        // Follow the other person's changes while watching.
        if (!first || pending.current) await reload().catch(() => undefined);
      }
    },
    [courseId, reload],
  );

  useEffect(() => {
    if (!canWrite) return;
    void heartbeat();
    const iv = setInterval(() => void heartbeat(), HEARTBEAT_MS);
    const release = () => void api.unlock(courseId);
    window.addEventListener('pagehide', release);
    return () => {
      clearInterval(iv);
      window.removeEventListener('pagehide', release);
      release();
    };
  }, [canWrite, courseId, heartbeat]);

  const flush = useCallback(async () => {
    if (saving.current) return;
    const toSave = pending.current;
    if (!toSave) return;
    pending.current = null;
    saving.current = true;
    setStatus('saving');
    try {
      const r = await api.saveCourse(courseId, revision.current, toSave);
      revision.current = r.revision;
      setStatus(pending.current ? 'unsaved' : 'saved');
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setStatus('conflict');
      else if (e instanceof ApiError && e.status === 423) {
        // Someone took over: their version wins. Show it and stop saving.
        lockedRef.current = e.body?.lockedBy ?? '?';
        setLockedBy(lockedRef.current);
        setLockedBySelf(!!e.body?.sameUser);
        await reload().catch(() => undefined);
      } else {
        setStatus('error');
        pending.current = pending.current ?? toSave; // retry on next change
      }
    } finally {
      saving.current = false;
      if (pending.current) timer.current = setTimeout(flush, AUTOSAVE_MS);
    }
  }, [courseId]);

  const schedule = useCallback(
    (next: Course) => {
      pending.current = next;
      setStatus((s) => (s === 'conflict' ? s : 'unsaved'));
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, AUTOSAVE_MS);
    },
    [flush],
  );

  // Save before leaving the page.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current || saving.current) {
        void flush();
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [flush]);

  /**
   * Applies a change. Edits with the same `key` in quick succession (typing) are
   * merged into one undo step.
   */
  const update = useCallback(
    (recipe: (draft: Course) => void, key = 'edit') => {
      const current = latest.current;
      if (!current || role === 'viewer' || lockedRef.current) return;
      const next = produce(current, recipe);
      if (next === current) return;
      const now = Date.now();
      const coalesce = lastEdit.current && lastEdit.current.key === key && now - lastEdit.current.at < COALESCE_MS;
      if (!coalesce) {
        past.current.push(current);
        if (past.current.length > HISTORY_LIMIT) past.current.shift();
      }
      lastEdit.current = { key, at: now };
      future.current = [];
      latest.current = next;
      setDoc(next);
      schedule(next);
    },
    [role, schedule],
  );

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev || !latest.current) return;
    future.current.push(latest.current);
    latest.current = prev;
    lastEdit.current = null;
    setDoc(prev);
    schedule(prev);
    force((n) => n + 1);
  }, [schedule]);

  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next || !latest.current) return;
    past.current.push(latest.current);
    latest.current = next;
    lastEdit.current = null;
    setDoc(next);
    schedule(next);
    force((n) => n + 1);
  }, [schedule]);

  return {
    doc,
    role,
    readOnly: role === 'viewer' || !!lockedBy,
    lockedBy,
    lockedBySelf,
    /** take the lock from whoever has it (they become read-only) */
    takeOver: () => heartbeat(true),
    replace,
    revision: () => revision.current,
    status,
    loadError,
    update,
    undo,
    redo,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
    saveNow: flush,
  };
}

export type CourseDoc = ReturnType<typeof useCourseDoc>;
