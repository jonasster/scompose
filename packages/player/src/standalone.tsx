import { createRoot } from 'react-dom/client';
import type { Course } from '@scomposer/schema';
import { detectRuntime } from '@scomposer/scorm';
import { Player } from './Player';
import './player.css';

declare global {
  interface Window {
    __COURSE__?: Course;
  }
}

// Entry point inside an exported SCORM package. course.js sets window.__COURSE__.
const course = window.__COURSE__;
const root = document.getElementById('root');
if (course && root) {
  const runtime = detectRuntime(course.settings.scormVersion, `sb-course-${course.id}`);
  (window as unknown as { __SB_RUNTIME__: unknown }).__SB_RUNTIME__ = runtime; // for support/debugging
  createRoot(root).render(<Player course={course} runtime={runtime} />);
} else if (root) {
  root.textContent = 'Course data is missing (course.js).';
}
