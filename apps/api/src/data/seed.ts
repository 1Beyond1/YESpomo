import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { DEFAULT_USER_SETTINGS, formatLocalDate, getDefaultKaoyanExam } from '@yespomo/shared';
import { runInTransaction } from '../db/index.js';
import { addDays, createDefaultSubjectsForUser } from '../db/queries.js';
import { hashPassword } from '../middleware/auth.js';

function makeLocalIso(dateStr: string, hour: number, minute: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y!, m! - 1, d!, hour, minute, 0, 0).toISOString();
}

export function seedDemoData(db: DatabaseSync, enabled: boolean): void {
  if (!enabled) return;

  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
  if (Number(existing.cnt) > 0) return;

  runInTransaction(db, () => {
    const now = new Date();
    const nowIso = now.toISOString();
    const today = formatLocalDate(now);
    const defaultExam = getDefaultKaoyanExam(now);

    const demoId = randomUUID();
    const companionId = randomUUID();
    const settingsJson = JSON.stringify(DEFAULT_USER_SETTINGS);
    const demoPasswordHash = hashPassword('yespomo123');
    const companionPasswordHash = hashPassword('yespomo123');

    const insertUser = db.prepare(
      `INSERT INTO users (
         id, username, email, password_hash, display_name, bio, avatar_color,
         friend_code, exam_name, exam_date, target_school, daily_goal_minutes,
         settings_json, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    insertUser.run(
      demoId,
      'demo',
      'demo@yespomo.app',
      demoPasswordHash,
      '林微',
      '沉下心把每天的番茄做扎实，一战成硕。',
      '#D97757',
      'YP-7K3M',
      defaultExam.examName,
      defaultExam.examDate,
      '理想院校',
      360,
      settingsJson,
      addDays(today, -30) + 'T08:00:00.000Z'
    );

    insertUser.run(
      companionId,
      'companion',
      'companion@yespomo.app',
      companionPasswordHash,
      '阿舟',
      '图书馆四楼靠窗，数学与专业课同步冲刺中。',
      '#3D6B59',
      'YP-8N4W',
      defaultExam.examName,
      defaultExam.examDate,
      '目标 985 计算机学院',
      360,
      settingsJson,
      addDays(today, -28) + 'T08:30:00.000Z'
    );

    // Default 4 Kaoyan subjects: [数学, 英语, 专业课, 政治]
    const demoSubjectIds = createDefaultSubjectsForUser(db, demoId);
    const compSubjectIds = createDefaultSubjectsForUser(db, companionId);

    const [mathId, englishId, majorId, politicsId] = demoSubjectIds;
    const [cMathId, cEnglishId, cMajorId, cPoliticsId] = compSubjectIds;

    // 4 realistic Kaoyan todos for demo
    const insertTodo = db.prepare(
      `INSERT INTO todos (
         id, user_id, subject_id, title, estimated_pomos, completed_pomos,
         is_done, due_date, priority, sort_order, completed_at, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const todoMathId = randomUUID();
    const todoEnglishId = randomUUID();
    const todoMajorId = randomUUID();
    const todoPoliticsId = randomUUID();

    insertTodo.run(
      todoMathId,
      demoId,
      mathId ?? null,
      '数学真题 2023 套卷限时模拟与错题复盘',
      4,
      2,
      0,
      today,
      3,
      0,
      null,
      makeLocalIso(today, 7, 50)
    );
    insertTodo.run(
      todoEnglishId,
      demoId,
      englishId ?? null,
      '英语一 2022 Text 3-4 精读与长难句拆解',
      2,
      1,
      0,
      today,
      2,
      1,
      null,
      makeLocalIso(today, 8, 0)
    );
    insertTodo.run(
      todoMajorId,
      demoId,
      majorId ?? null,
      '专业课操作系统内存管理与页面置换专题',
      3,
      1,
      0,
      addDays(today, 1),
      3,
      2,
      null,
      makeLocalIso(today, 8, 10)
    );
    insertTodo.run(
      todoPoliticsId,
      demoId,
      politicsId ?? null,
      '肖八第 3 套选择题二刷与易错考点背诵',
      2,
      2,
      1,
      today,
      1,
      3,
      makeLocalIso(today, 12, 10),
      makeLocalIso(addDays(today, -1), 21, 0)
    );

    // Focus sessions over the past 21 days for demo
    const insertSession = db.prepare(
      `INSERT INTO focus_sessions (
         id, client_id, user_id, subject_id, todo_id, mode, phase,
         planned_seconds, actual_seconds, status, note, started_at, ended_at, session_date
       ) VALUES (?, ?, ?, ?, ?, ?, 'focus', ?, ?, 'completed', ?, ?, ?, ?)`
    );

    const sampleNotes = [
      '中值定理与多元微分压轴题梳理清晰',
      '真题阅读错 2 题，长难句主干拆解更顺手了',
      '整理完进程同步与 PV 操作经典模型',
      '马原与史纲时间轴易混选择题复盘',
      '线代相似对角化专题提速明显',
      '作文模板仿写一篇，过渡自然了许多',
      '数据结构图论最短路径与拓扑排序真题二刷',
      '概率论极大似然估计与数字特征综合训练',
    ];

    // Past 20 days (leave day -13 empty for natural rest-day contrast, giving a 13-day active streak)
    for (let daysAgo = 20; daysAgo >= 1; daysAgo -= 1) {
      if (daysAgo === 13) continue;
      const dateStr = addDays(today, -daysAgo);

      // Vary daily study volume smoothly between 2 and 7 pomodoros (100m - 375m)
      const pattern = [4, 6, 5, 3, 7, 5, 4, 6, 5, 2, 6, 5, 4, 0, 5, 6, 7, 4, 5, 6, 5];
      const count = pattern[daysAgo] ?? 4;
      const startHours = [8, 9, 10, 14, 15, 19, 20];

      for (let i = 0; i < count; i += 1) {
        const subjIdx = (daysAgo + i) % demoSubjectIds.length;
        const subjectId = demoSubjectIds[subjIdx] ?? null;
        const durationMin = i === 0 && daysAgo % 5 === 0 ? 90 : 50;
        const mode = durationMin === 90 ? 'exam' : 'pomodoro';
        const hour = startHours[i % startHours.length]!;
        const startIso = makeLocalIso(dateStr, hour, 10);
        const endIso = new Date(Date.parse(startIso) + durationMin * 60_000).toISOString();
        const note = sampleNotes[(daysAgo * 3 + i) % sampleNotes.length]!;

        insertSession.run(
          randomUUID(),
          null,
          demoId,
          subjectId,
          null,
          mode,
          durationMin * 60,
          durationMin * 60,
          note,
          startIso,
          endIso,
          dateStr
        );
      }
    }

    // Today's sessions for demo (3 sessions = 150 minutes)
    const todayDemoSessions: Array<{
      subjectId: string | null;
      todoId: string | null;
      hour: number;
      minutes: number;
      note: string;
    }> = [
      {
        subjectId: mathId ?? null,
        todoId: todoMathId,
        hour: 8,
        minutes: 50,
        note: '完成 2023 数一选填与两道高数大题，节奏稳定',
      },
      {
        subjectId: englishId ?? null,
        todoId: todoEnglishId,
        hour: 10,
        minutes: 50,
        note: '精读完 Text 3，摘录 6 组高频学术替换词',
      },
      {
        subjectId: majorId ?? null,
        todoId: todoMajorId,
        hour: 14,
        minutes: 50,
        note: '页面置换算法 LRU 与 Clock 对比笔记整理完毕',
      },
    ];

    for (const s of todayDemoSessions) {
      const startIso = makeLocalIso(today, s.hour, 15);
      const endIso = new Date(Date.parse(startIso) + s.minutes * 60_000).toISOString();
      insertSession.run(
        randomUUID(),
        null,
        demoId,
        s.subjectId,
        s.todoId,
        'pomodoro',
        s.minutes * 60,
        s.minutes * 60,
        s.note,
        startIso,
        endIso,
        today
      );
    }

    // Companion's focus sessions (past 6 days + today = 7-day streak)
    const compSubjects = [cMathId, cMajorId, cEnglishId, cPoliticsId];
    for (let daysAgo = 6; daysAgo >= 1; daysAgo -= 1) {
      const dateStr = addDays(today, -daysAgo);
      for (let i = 0; i < 4; i += 1) {
        const startIso = makeLocalIso(dateStr, [9, 14, 16, 20][i]!, 0);
        const endIso = new Date(Date.parse(startIso) + 50 * 60_000).toISOString();
        insertSession.run(
          randomUUID(),
          null,
          companionId,
          compSubjects[(daysAgo + i) % compSubjects.length] ?? null,
          null,
          'pomodoro',
          3000,
          3000,
          '图书馆专注打卡',
          startIso,
          endIso,
          dateStr
        );
      }
    }

    // Today's 3 sessions for companion (160 mins)
    const compToday = [
      { subj: cMathId ?? null, hour: 8, mins: 55 },
      { subj: cMajorId ?? null, hour: 10, mins: 55 },
      { subj: cEnglishId ?? null, hour: 14, mins: 50 },
    ];
    for (const item of compToday) {
      const startIso = makeLocalIso(today, item.hour, 20);
      const endIso = new Date(Date.parse(startIso) + item.mins * 60_000).toISOString();
      insertSession.run(
        randomUUID(),
        null,
        companionId,
        item.subj,
        null,
        'pomodoro',
        item.mins * 60,
        item.mins * 60,
        '保持状态，稳步推进',
        startIso,
        endIso,
        today
      );
    }

    // Active focusing presence for companion so demo user sees a live study buddy immediately
    const presenceStart = new Date(now.getTime() - 15 * 60_000).toISOString();
    const presenceEnd = new Date(now.getTime() + 35 * 60_000).toISOString();
    db.prepare(
      `INSERT INTO active_presence (
         user_id, status, subject_name, subject_color, task_title, mode, started_at, ends_at, updated_at
       ) VALUES (?, 'focusing', '专业课', '#4B6782', '操作系统真题大题复盘', 'pomodoro', ?, ?, ?)`
    ).run(companionId, presenceStart, presenceEnd, nowIso);

    // Bidirectional friendship between demo and companion
    const insertFriend = db.prepare(
      'INSERT INTO friendships (user_id, friend_id, created_at) VALUES (?, ?, ?)'
    );
    const friendCreated = addDays(today, -20) + 'T10:00:00.000Z';
    insertFriend.run(demoId, companionId, friendCreated);
    insertFriend.run(companionId, demoId, friendCreated);

    // 2 warm encouragement notes from companion to demo
    const insertNote = db.prepare(
      `INSERT INTO companion_notes (
         id, from_user_id, to_user_id, content, mood_tag, note_date, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    insertNote.run(
      randomUUID(),
      companionId,
      demoId,
      '数学真题做累了记得起来喝口热水、看看窗外，今晚十点半准时收工，明早继续并肩作战。',
      '注意休息',
      addDays(today, -1),
      makeLocalIso(addDays(today, -1), 20, 45)
    );

    insertNote.run(
      randomUUID(),
      companionId,
      demoId,
      '今天图书馆四楼的光很温柔，刚刷完一套专业课大题。按自己的节奏稳扎稳打，十二月我们一定一起上岸！',
      '一起上岸',
      today,
      new Date(now.getTime() - 25 * 60_000).toISOString()
    );

    // 1 warm sample cheer from companion to demo
    db.prepare(
      `INSERT INTO companion_cheers (id, from_user_id, to_user_id, kind, created_at)
       VALUES (?, ?, ?, 'tea', ?)`
    ).run(randomUUID(), companionId, demoId, new Date(now.getTime() - 12 * 60_000).toISOString());
  });
}
