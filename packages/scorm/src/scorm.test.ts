import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { newCourse } from '@scomposer/schema';
import { decodeState, emptyState, encodeState, encodeStateWithin, SCORM12_SUSPEND_LIMIT } from './state';
import { createScorm12Runtime, createScorm2004Runtime } from './runtime';
import { buildManifest, toXmlId } from './manifest';
import { buildScormPackage } from './package';
import { scorm12Duration, scorm2004Duration } from './time';

function fakeApi(initial: Record<string, string> = {}) {
  const data: Record<string, string> = { 'cmi.interactions._count': '0', ...initial };
  const calls: string[] = [];
  const setValue = (k: string, v: string) => {
    data[k] = v;
    calls.push(k);
    const m = k.match(/^cmi\.interactions\.(\d+)\.id$/);
    if (m) data['cmi.interactions._count'] = String(Number(m[1]) + 1);
    return 'true';
  };
  return {
    data,
    calls,
    api12: {
      LMSInitialize: () => 'true',
      LMSFinish: () => 'true',
      LMSGetValue: (k: string) => data[k] ?? '',
      LMSSetValue: setValue,
      LMSCommit: () => 'true',
      LMSGetLastError: () => '0',
      LMSGetErrorString: () => '',
    },
    api2004: {
      Initialize: () => 'true',
      Terminate: () => 'true',
      GetValue: (k: string) => data[k] ?? '',
      SetValue: setValue,
      Commit: () => 'true',
      GetLastError: () => '0',
      GetErrorString: () => '',
    },
  };
}

describe('learner state', () => {
  it('round-trips through suspend data', () => {
    const s = {
      ...emptyState(),
      location: 'abc',
      completedLessons: ['l1', 'l2'],
      passedGates: ['g1'],
      completedBlocks: ['b1'],
      quizzes: { q1: { best: 85, attempts: 2, passed: true } },
    };
    expect(decodeState(encodeState(s))).toEqual(s);
  });

  it('returns empty state for garbage', () => {
    expect(decodeState('not-valid')).toEqual(emptyState());
    expect(decodeState('')).toEqual(emptyState());
  });

  it('stays within the SCORM 1.2 limit by dropping detail', () => {
    const many = Array.from({ length: 2000 }, (_, i) => `blk${i}x${Math.random().toString(36).slice(2, 10)}`);
    const s = { ...emptyState(), completedLessons: ['l1'], completedBlocks: many, passedGates: [] };
    const encoded = encodeStateWithin(s, SCORM12_SUSPEND_LIMIT);
    expect(encoded.length).toBeLessThanOrEqual(SCORM12_SUSPEND_LIMIT);
    expect(decodeState(encoded).completedLessons).toEqual(['l1']);
  });
});

describe('time formats', () => {
  it('formats SCORM 1.2 timespans', () => {
    expect(scorm12Duration(3723_450)).toBe('0001:02:03.45');
  });
  it('formats SCORM 2004 durations', () => {
    expect(scorm2004Duration(3723_450)).toBe('PT1H2M3.45S');
  });
});

describe('SCORM 1.2 runtime', () => {
  it('marks a new attempt incomplete and resumes state', () => {
    const f = fakeApi({ 'cmi.core.lesson_status': 'not attempted' });
    const rt = createScorm12Runtime(f.api12);
    const state = rt.start();
    expect(f.data['cmi.core.lesson_status']).toBe('incomplete');
    expect(state).toEqual(emptyState());
  });

  it('maps status combinations', () => {
    const f = fakeApi();
    const rt = createScorm12Runtime(f.api12);
    rt.start();
    rt.reportStatus({ complete: false, success: 'failed', scorePercent: 40, progress: 0.5 });
    expect(f.data['cmi.core.lesson_status']).toBe('failed');
    expect(f.data['cmi.core.score.raw']).toBe('40');
    rt.reportStatus({ complete: true, success: 'passed', scorePercent: 90, progress: 1 });
    expect(f.data['cmi.core.lesson_status']).toBe('passed');
    rt.reportStatus({ complete: false, success: 'unknown', progress: 0.5 });
    expect(f.data['cmi.core.lesson_status']).toBe('passed'); // never downgraded
  });

  it('records choice interactions with letter tokens', () => {
    const f = fakeApi();
    const rt = createScorm12Runtime(f.api12);
    rt.start();
    rt.recordInteraction({ id: 'l1_q1', type: 'choice', description: 'Q', response: ['zz'], correct: ['aa'], choices: ['aa', 'zz', 'mm'], result: 'incorrect' });
    expect(f.data['cmi.interactions.0.student_response']).toBe('b');
    expect(f.data['cmi.interactions.0.correct_responses.0.pattern']).toBe('a');
    expect(f.data['cmi.interactions.0.result']).toBe('wrong');
  });

  it('sets exit suspend when terminating an unfinished attempt', () => {
    const f = fakeApi();
    const rt = createScorm12Runtime(f.api12);
    rt.start();
    rt.terminate();
    expect(f.data['cmi.core.exit']).toBe('suspend');
  });
});

describe('SCORM 2004 runtime', () => {
  it('reports completion and success separately', () => {
    const f = fakeApi({ 'cmi.completion_status': 'unknown' });
    const rt = createScorm2004Runtime(f.api2004);
    rt.start();
    expect(f.data['cmi.completion_status']).toBe('incomplete');
    rt.reportStatus({ complete: true, success: 'failed', scorePercent: 50, progress: 1 });
    expect(f.data['cmi.completion_status']).toBe('completed');
    expect(f.data['cmi.success_status']).toBe('failed');
    expect(f.data['cmi.score.scaled']).toBe('0.50');
    expect(f.data['cmi.progress_measure']).toBe('1.00');
  });

  it('uses [,] delimiters for choice responses', () => {
    const f = fakeApi();
    const rt = createScorm2004Runtime(f.api2004);
    rt.start();
    rt.recordInteraction({ id: 'l1_q1', type: 'choice', description: 'Q', response: ['a', 'b'], correct: ['a', 'b'], result: 'correct' });
    expect(f.data['cmi.interactions.0.learner_response']).toBe('a[,]b');
    expect(f.data['cmi.interactions.0.result']).toBe('correct');
  });

  it('formats fill-in, matching and sequencing for 2004', () => {
    const f = fakeApi();
    const rt = createScorm2004Runtime(f.api2004);
    rt.start();
    rt.recordInteraction({ id: 'q1', type: 'fill-in', description: 'Q', response: ['1974', 'Aalborg'], correct: ['1974', 'Aalborg'], result: 'correct' });
    rt.recordInteraction({ id: 'q2', type: 'matching', description: 'Q', response: ['1.b', '2.a'], correct: ['1.a', '2.b'], result: 'incorrect' });
    rt.recordInteraction({ id: 'q3', type: 'sequencing', description: 'Q', response: ['b', 'a'], correct: ['a', 'b'], result: 'incorrect' });
    expect(f.data['cmi.interactions.0.type']).toBe('fill-in');
    expect(f.data['cmi.interactions.0.correct_responses.0.pattern']).toBe('{case_matters=false}1974[,]Aalborg');
    expect(f.data['cmi.interactions.1.learner_response']).toBe('1[.]b[,]2[.]a');
    expect(f.data['cmi.interactions.2.correct_responses.0.pattern']).toBe('a[,]b');
  });
});

describe('partly right answers (partial credit)', () => {
  it('are written as a decimal result in SCORM 1.2 and 2004', () => {
    const f12 = fakeApi();
    const rt12 = createScorm12Runtime(f12.api12);
    rt12.start();
    rt12.recordInteraction({ id: 'q1', type: 'sequencing', description: 'Q', response: ['a', 'b', 'd', 'c'], correct: ['a', 'b', 'c', 'd'], result: 0.5 });
    rt12.recordInteraction({ id: 'q2', type: 'fill-in', description: 'Q', response: ['1974', 'x', 'y'], correct: ['1974', 'b', 'c'], result: 1 / 3 });
    expect(f12.data['cmi.interactions.0.result']).toBe('0.5');
    expect(f12.data['cmi.interactions.1.result']).toBe('0.3333');

    const f04 = fakeApi();
    const rt04 = createScorm2004Runtime(f04.api2004);
    rt04.start();
    rt04.recordInteraction({ id: 'q1', type: 'matching', description: 'Q', response: ['1.a', '2.c', '3.b'], correct: ['1.a', '2.b', '3.c'], result: 1 / 3 });
    expect(f04.data['cmi.interactions.0.result']).toBe('0.3333');
  });
});

describe('SCORM 1.2 interactions for new question types', () => {
  it('uses comma-separated responses', () => {
    const f = fakeApi();
    const rt = createScorm12Runtime(f.api12);
    rt.start();
    rt.recordInteraction({ id: 'q1', type: 'matching', description: 'Q', response: ['1.b', '2.a'], correct: ['1.a', '2.b'], result: 'incorrect' });
    rt.recordInteraction({ id: 'q2', type: 'fill-in', description: 'Q', response: ['a, b'], correct: ['ab'], result: 'incorrect' });
    expect(f.data['cmi.interactions.0.type']).toBe('matching');
    expect(f.data['cmi.interactions.0.student_response']).toBe('1.b,2.a');
    expect(f.data['cmi.interactions.0.result']).toBe('wrong');
    expect(f.data['cmi.interactions.1.student_response']).toBe('a  b');
  });
});

describe('manifest', () => {
  it('makes valid XML ids', () => {
    expect(toXmlId('123 abc')).toBe('id_123_abc');
  });

  it('declares the right schema version', () => {
    const m12 = buildManifest({ identifier: 'c1', title: 'A & B', version: '1.2', files: ['index.html'] });
    expect(m12).toContain('<schemaversion>1.2</schemaversion>');
    expect(m12).toContain('adlcp:scormtype="sco"');
    expect(m12).toContain('A &amp; B');
    const m04 = buildManifest({ identifier: 'c1', title: 'T', version: '2004', files: ['index.html'] });
    expect(m04).toContain('2004 4th Edition');
    expect(m04).toContain('adlcp:scormType="sco"');
  });
});

describe('package builder', () => {
  it('produces a zip with manifest, launch page and rewritten media', async () => {
    const course = newCourse('Testkursus');
    const lesson = course.outline[0];
    if (lesson.kind === 'lesson' && lesson.lessonType === 'blocks') {
      lesson.blocks.push({ id: 'img1', type: 'image', variant: 'centered', src: 'media:m1', alt: 'x', decorative: false, caption: '', html: '' });
    }
    const zipBytes = await buildScormPackage({
      course,
      version: '2004',
      playerJs: 'console.log(1)',
      playerCss: 'body{}',
      media: [{ id: 'm1', ext: 'png', data: new Uint8Array([1, 2, 3]) }],
    });
    const zip = await JSZip.loadAsync(zipBytes);
    const names = Object.keys(zip.files);
    expect(names).toEqual(expect.arrayContaining(['imsmanifest.xml', 'index.html', 'course.js', 'assets/player.js', 'media/m1.png']));
    const courseJs = await zip.file('course.js')!.async('string');
    expect(courseJs).toContain('"src":"media/m1.png"');
    expect(courseJs).toContain('"scormVersion":"2004"');
  });
});

describe('saved block state', () => {
  it('round-trips and is dropped first when space runs out', () => {
    const s = { ...emptyState(), completedLessons: ['l1'], blockState: { scn1: 'sceneA|3' } };
    expect(decodeState(encodeState(s)).blockState).toEqual({ scn1: 'sceneA|3' });
    expect(decodeState(encodeState(emptyState())).blockState).toEqual({});
    const huge = { ...s, blockState: Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`b${i}x${Math.random().toString(36)}`, `s${Math.random().toString(36)}|${i}`])) };
    const decoded = decodeState(encodeStateWithin(huge, SCORM12_SUSPEND_LIMIT));
    expect(decoded.blockState).toEqual({});
    expect(decoded.completedLessons).toEqual(['l1']);
  });
});
