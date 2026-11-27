import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Circle,
  Play,
  Plus,
  Trash2,
  BookMarked,
  Clock3,
  Flame,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import {
  SUBJECT_COLOR_PALETTE,
  formatLocalDate,
  formatMinutesZh,
  type TodoPriority,
} from '@yespomo/shared';
import { api, sessionSyncQueue } from '../lib/api';
import { useTimerStore } from '../store/useTimerStore';
import { toast } from '../store/useToastStore';

const PRIORITY_META: Record<TodoPriority, { label: string; tone: string }> = {
  1: { label: '常规', tone: 'text-[var(--ink-muted)] bg-[var(--bg-subtle)]' },
  2: { label: '重要', tone: 'text-[var(--ochre)] bg-[var(--ochre-soft)]' },
  3: { label: '冲刺', tone: 'text-[var(--clay)] bg-[var(--clay-soft)]' },
};

export const TasksPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const selectTodo = useTimerStore((s) => s.selectTodo);
  const todayDate = formatLocalDate();

  // Task filter & form state
  const [filterSubjectId, setFilterSubjectId] = useState<string>('all');
  const [showCompleted, setShowCompleted] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubjectId, setNewSubjectId] = useState<string>('');
  const [newEstPomos, setNewEstPomos] = useState(2);
  const [newPriority, setNewPriority] = useState<TodoPriority>(1);

  // Subject create & inline edit form
  const [showAddSubject, setShowAddSubject] = useState(false);
  const [subjName, setSubjName] = useState('');
  const [subjColor, setSubjColor] = useState(SUBJECT_COLOR_PALETTE[0].hex);
  const [subjGoalHours, setSubjGoalHours] = useState(8);

  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editSubjName, setEditSubjName] = useState('');
  const [editSubjColor, setEditSubjColor] = useState(SUBJECT_COLOR_PALETTE[0].hex);
  const [editSubjGoalHours, setEditSubjGoalHours] = useState(8);

  // Todo inline edit state
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null);
  const [editTodoTitle, setEditTodoTitle] = useState('');
  const [editTodoSubjectId, setEditTodoSubjectId] = useState<string>('');
  const [editTodoEstPomos, setEditTodoEstPomos] = useState(2);
  const [editTodoPriority, setEditTodoPriority] = useState<TodoPriority>(1);
  const [clearingDone, setClearingDone] = useState(false);

  // Manual backfill form
  const [manualSubjectId, setManualSubjectId] = useState('');
  const [manualMinutes, setManualMinutes] = useState(50);
  const [manualDate, setManualDate] = useState(todayDate);
  const [manualNote, setManualNote] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  const { data: subjectsData } = useQuery({
    queryKey: ['subjects'],
    queryFn: () => api.getSubjects(false),
    staleTime: 60_000,
  });

  const { data: todosData, isLoading: todosLoading } = useQuery({
    queryKey: ['todos', 'all'],
    queryFn: () => api.getTodos({ status: 'all' }),
    staleTime: 20_000,
  });

  const subjects = subjectsData?.subjects ?? [];
  const allTodos = todosData?.todos ?? [];

  const filteredTodos = useMemo(() => {
    return allTodos.filter((t) => {
      if (t.isDone !== showCompleted) return false;
      if (filterSubjectId !== 'all' && t.subjectId !== filterSubjectId) return false;
      return true;
    });
  }, [allTodos, showCompleted, filterSubjectId]);

  const activeCount = useMemo(() => allTodos.filter((t) => !t.isDone).length, [allTodos]);
  const doneCount = useMemo(() => allTodos.filter((t) => t.isDone).length, [allTodos]);

  const createTodoMutation = useMutation({
    mutationFn: () =>
      api.createTodo({
        title: newTitle.trim(),
        subjectId: newSubjectId || subjects[0]?.id || null,
        estimatedPomos: newEstPomos,
        priority: newPriority,
        dueDate: todayDate,
      }),
    onSuccess: () => {
      setNewTitle('');
      setNewEstPomos(2);
      setNewPriority(1);
      queryClient.invalidateQueries({ queryKey: ['todos'] });
      toast.success('已添加备考任务');
    },
    onError: () => toast.error('添加失败，请检查输入'),
  });

  const toggleTodoMutation = useMutation({
    mutationFn: ({ id, isDone }: { id: string; isDone: boolean }) =>
      api.updateTodo(id, { isDone }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['todos'] });
    },
  });

  const deleteTodoMutation = useMutation({
    mutationFn: (id: string) => api.deleteTodo(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['todos'] });
      toast.info('已删除任务');
    },
  });

  const updateTodoMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: {
        title: string;
        subjectId: string | null;
        estimatedPomos: number;
        priority: TodoPriority;
      };
    }) => api.updateTodo(id, payload),
    onSuccess: () => {
      setEditingTodoId(null);
      queryClient.invalidateQueries({ queryKey: ['todos'] });
      toast.success('任务已更新');
    },
    onError: () => toast.error('更新任务失败'),
  });

  const updateSubjectMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: { name: string; color: string; weeklyGoalMinutes: number };
    }) => api.updateSubject(id, payload),
    onSuccess: () => {
      setEditingSubjectId(null);
      queryClient.invalidateQueries({ queryKey: ['subjects'] });
      queryClient.invalidateQueries({ queryKey: ['todos'] });
      queryClient.invalidateQueries({ queryKey: ['stats'] });
      toast.success('科目设置已更新');
    },
    onError: () => toast.error('更新科目失败'),
  });

  const handleClearCompletedTodos = async () => {
    const doneTodos = allTodos.filter((t) => t.isDone);
    if (doneTodos.length === 0) return;
    setClearingDone(true);
    try {
      await Promise.all(doneTodos.map((t) => api.deleteTodo(t.id)));
      queryClient.invalidateQueries({ queryKey: ['todos'] });
      toast.success(`已清理 ${doneTodos.length} 条已完成任务`);
    } catch {
      toast.error('清理失败，请稍后重试');
    } finally {
      setClearingDone(false);
    }
  };

  const createSubjectMutation = useMutation({
    mutationFn: () =>
      api.createSubject({
        name: subjName.trim(),
        color: subjColor,
        weeklyGoalMinutes: Math.max(60, Math.round(subjGoalHours * 60)),
      }),
    onSuccess: () => {
      setSubjName('');
      setShowAddSubject(false);
      queryClient.invalidateQueries({ queryKey: ['subjects'] });
      toast.success('新科目已添加');
    },
    onError: () => toast.error('添加科目失败'),
  });

  const deleteSubjectMutation = useMutation({
    mutationFn: (id: string) => api.deleteSubject(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subjects'] });
      queryClient.invalidateQueries({ queryKey: ['todos'] });
      toast.info('科目已归档移除');
    },
  });

  const handleManualBackfill = async (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Math.max(1, Math.min(600, Math.round(manualMinutes)));
    setSavingManual(true);
    try {
      const now = new Date();
      const endedAt = now.toISOString();
      const startedAt = new Date(now.getTime() - mins * 60_000).toISOString();
      await sessionSyncQueue.submitOrEnqueue({
        subjectId: manualSubjectId || subjects[0]?.id || null,
        todoId: null,
        mode: 'pomodoro',
        phase: 'focus',
        plannedSeconds: mins * 60,
        actualSeconds: mins * 60,
        status: 'manual',
        note: manualNote.trim(),
        startedAt,
        endedAt,
        sessionDate: manualDate || todayDate,
      });
      setManualNote('');
      queryClient.invalidateQueries({ queryKey: ['stats'] });
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
      queryClient.invalidateQueries({ queryKey: ['subjects'] });
      queryClient.invalidateQueries({ queryKey: ['companion'] });
      toast.success(`已补录 ${formatMinutesZh(mins)} 专注记录`);
    } catch {
      toast.error('补录失败，请稍后重试');
    } finally {
      setSavingManual(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
      <div>
        <h1 className="font-serif-editorial text-2xl sm:text-[28px] font-medium tracking-[-0.02em]">
          备考清单与科目
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          拆解每日复习任务，选中即可直达番茄钟；线下自习也可随时补录
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Todo List */}
        <section className="lg:col-span-8 space-y-4">
          {/* Add Todo Form Card */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newTitle.trim()) return;
              createTodoMutation.mutate();
            }}
            className="paper-card rounded-2xl p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="输入具体可落地的任务，如：完成 2021 数学一真题选填 + 错题整理…"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm"
              />
              <button
                type="submit"
                disabled={!newTitle.trim() || createTodoMutation.isPending}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium transition-colors disabled:opacity-50 shrink-0"
              >
                <Plus className="w-4 h-4" />
                加入清单
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <select
                value={newSubjectId || subjects[0]?.id || ''}
                onChange={(e) => setNewSubjectId(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--ink-secondary)]">
                预计番茄
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={newEstPomos}
                  onChange={(e) => setNewEstPomos(Math.max(1, Number(e.target.value) || 1))}
                  className="w-10 text-center font-mono-num text-[var(--ink-primary)] bg-transparent focus:outline-none"
                />
              </label>

              <div className="inline-flex items-center gap-1 bg-[var(--bg-subtle)] p-0.5 rounded-lg border border-[var(--border-hairline)]">
                {([1, 2, 3] as TodoPriority[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setNewPriority(p)}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      newPriority === p
                        ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] font-medium shadow-2xs'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {PRIORITY_META[p].label}
                  </button>
                ))}
              </div>
            </div>
          </form>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setFilterSubjectId('all')}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                  filterSubjectId === 'all'
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-canvas)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                全部科目
              </button>
              {subjects.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setFilterSubjectId(s.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                    filterSubjectId === s.id
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] border-[var(--border-strong)] shadow-2xs'
                      : 'bg-transparent border-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  {s.name}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {showCompleted && doneCount > 0 && (
                <button
                  type="button"
                  disabled={clearingDone}
                  onClick={() => void handleClearCompletedTodos()}
                  className="px-2.5 py-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--clay-soft)] hover:text-[var(--clay)] text-xs text-[var(--ink-secondary)] transition-colors disabled:opacity-50"
                >
                  {clearingDone ? '清理中…' : '清空已完成'}
                </button>
              )}
              <div className="inline-flex p-0.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-xs">
                <button
                  type="button"
                  onClick={() => setShowCompleted(false)}
                  className={`px-3 py-1 rounded-md transition-colors ${
                    !showCompleted
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] font-medium'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  待完成 ({activeCount})
                </button>
                <button
                  type="button"
                  onClick={() => setShowCompleted(true)}
                  className={`px-3 py-1 rounded-md transition-colors ${
                    showCompleted
                      ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] font-medium'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  已完成 ({doneCount})
                </button>
              </div>
            </div>
          </div>

          {/* Task Items */}
          <div className="paper-card rounded-2xl divide-y divide-[var(--border-hairline)] overflow-hidden">
            {todosLoading ? (
              <div className="p-8 text-center text-sm text-[var(--ink-muted)]">正在加载清单…</div>
            ) : filteredTodos.length === 0 ? (
              <div className="p-10 text-center text-sm text-[var(--ink-muted)]">
                {showCompleted ? '还没有已完成的任务，完成一个番茄后记得勾掉它' : '该分类下暂无待办任务'}
              </div>
            ) : (
              filteredTodos.map((todo) => {
                const isEditing = editingTodoId === todo.id;
                if (isEditing) {
                  return (
                    <form
                      key={todo.id}
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!editTodoTitle.trim()) return;
                        updateTodoMutation.mutate({
                          id: todo.id,
                          payload: {
                            title: editTodoTitle.trim(),
                            subjectId: editTodoSubjectId || null,
                            estimatedPomos: editTodoEstPomos,
                            priority: editTodoPriority,
                          },
                        });
                      }}
                      className="px-4 sm:px-5 py-3.5 bg-[var(--bg-subtle)]/65 space-y-2.5"
                    >
                      <input
                        type="text"
                        required
                        value={editTodoTitle}
                        onChange={(e) => setEditTodoTitle(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--accent)] text-sm focus:outline-none"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={editTodoSubjectId}
                            onChange={(e) => setEditTodoSubjectId(e.target.value)}
                            className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
                          >
                            <option value="">不关联科目</option>
                            {subjects.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
                            预计
                            <input
                              type="number"
                              min={1}
                              max={20}
                              value={editTodoEstPomos}
                              onChange={(e) =>
                                setEditTodoEstPomos(Math.max(1, Number(e.target.value) || 1))
                              }
                              className="w-10 text-center font-mono-num bg-transparent focus:outline-none"
                            />
                            番茄
                          </label>
                          <select
                            value={editTodoPriority}
                            onChange={(e) =>
                              setEditTodoPriority(Number(e.target.value) as TodoPriority)
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
                          >
                            <option value={1}>常规</option>
                            <option value={2}>重要</option>
                            <option value={3}>冲刺</option>
                          </select>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="submit"
                            disabled={updateTodoMutation.isPending}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white font-medium"
                          >
                            <Check className="w-3.5 h-3.5" />
                            保存
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingTodoId(null)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--ink-secondary)]"
                          >
                            <X className="w-3.5 h-3.5" />
                            取消
                          </button>
                        </div>
                      </div>
                    </form>
                  );
                }

                return (
                <div
                  key={todo.id}
                  className="px-4 sm:px-5 py-3.5 flex items-center gap-3 hover:bg-[var(--bg-surface-hover)]/60 transition-colors group"
                >
                  <button
                    type="button"
                    onClick={() =>
                      toggleTodoMutation.mutate({ id: todo.id, isDone: !todo.isDone })
                    }
                    className={`shrink-0 transition-colors ${
                      todo.isDone
                        ? 'text-[var(--sage)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--sage)]'
                    }`}
                    aria-label={todo.isDone ? '标为未完成' : '标为已完成'}
                  >
                    {todo.isDone ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : (
                      <Circle className="w-5 h-5" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div
                      className={`text-sm font-medium leading-snug ${
                        todo.isDone
                          ? 'line-through text-[var(--ink-muted)]'
                          : 'text-[var(--ink-primary)]'
                      }`}
                    >
                      {todo.title}
                    </div>
                    <div className="mt-1 flex items-center gap-2 flex-wrap text-[11.5px] text-[var(--ink-muted)]">
                      {todo.subjectName && (
                        <span className="inline-flex items-center gap-1 text-[var(--ink-secondary)]">
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: todo.subjectColor || '#D97757' }}
                          />
                          {todo.subjectName}
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10.5px] font-medium ${
                          PRIORITY_META[todo.priority].tone
                        }`}
                      >
                        {PRIORITY_META[todo.priority].label}
                      </span>
                      <span className="font-mono-num inline-flex items-center gap-1">
                        <Flame className="w-3 h-3 text-[var(--accent)]" />
                        {todo.completedPomos} / {todo.estimatedPomos} 番茄
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!todo.isDone && (
                      <button
                        type="button"
                        onClick={() => {
                          selectTodo(todo.id, todo.subjectId);
                          navigate('/');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white text-xs font-medium transition-colors"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        去专注
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTodoId(todo.id);
                        setEditTodoTitle(todo.title);
                        setEditTodoSubjectId(todo.subjectId ?? '');
                        setEditTodoEstPomos(todo.estimatedPomos);
                        setEditTodoPriority(todo.priority);
                      }}
                      aria-label="编辑任务"
                      title="编辑任务"
                      className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteTodoMutation.mutate(todo.id)}
                      aria-label="删除任务"
                      className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--clay)] hover:bg-[var(--clay-soft)] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Subjects Management & Manual Session Backfill */}
        <aside className="lg:col-span-4 space-y-5">
          {/* Subjects Panel */}
          <div className="paper-card rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-serif-editorial text-lg font-medium flex items-center gap-2">
                <BookMarked className="w-4 h-4 text-[var(--accent)]" />
                考研科目
              </h2>
              <button
                type="button"
                onClick={() => setShowAddSubject((v) => !v)}
                className="text-xs text-[var(--accent)] hover:underline inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                {showAddSubject ? '收起' : '新增科目'}
              </button>
            </div>

            {showAddSubject && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!subjName.trim()) return;
                  createSubjectMutation.mutate();
                }}
                className="mb-4 p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-3"
              >
                <input
                  type="text"
                  required
                  value={subjName}
                  onChange={(e) => setSubjName(e.target.value)}
                  placeholder="科目名，如：数学一 / 408"
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs focus:border-[var(--accent)] focus:outline-none"
                />
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)] mb-1.5">选择大地色标</div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {SUBJECT_COLOR_PALETTE.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.name}
                        onClick={() => setSubjColor(c.hex)}
                        className={`w-6 h-6 rounded-full transition-transform ${
                          subjColor === c.hex
                            ? 'scale-115 ring-2 ring-offset-2 ring-[var(--ink-primary)] ring-offset-[var(--bg-subtle)]'
                            : 'opacity-80 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--ink-secondary)]">每周目标（小时）</span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={subjGoalHours}
                    onChange={(e) => setSubjGoalHours(Math.max(1, Number(e.target.value) || 1))}
                    className="w-16 px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-center font-mono-num"
                  />
                </div>
                <button
                  type="submit"
                  disabled={createSubjectMutation.isPending}
                  className="w-full py-2 rounded-lg bg-[var(--accent)] text-white text-xs font-medium hover:bg-[var(--accent-hover)] transition-colors"
                >
                  保存科目
                </button>
              </form>
            )}

            <div className="space-y-3">
              {subjects.map((s) => {
                const isEditingSubj = editingSubjectId === s.id;
                if (isEditingSubj) {
                  return (
                    <form
                      key={s.id}
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!editSubjName.trim()) return;
                        updateSubjectMutation.mutate({
                          id: s.id,
                          payload: {
                            name: editSubjName.trim(),
                            color: editSubjColor,
                            weeklyGoalMinutes: Math.max(60, Math.round(editSubjGoalHours * 60)),
                          },
                        });
                      }}
                      className="p-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--accent)]/40 space-y-2.5"
                    >
                      <input
                        type="text"
                        required
                        value={editSubjName}
                        onChange={(e) => setEditSubjName(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs focus:border-[var(--accent)] focus:outline-none"
                      />
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {SUBJECT_COLOR_PALETTE.map((c) => (
                          <button
                            key={c.hex}
                            type="button"
                            title={c.name}
                            onClick={() => setEditSubjColor(c.hex)}
                            className={`w-5 h-5 rounded-full transition-transform ${
                              editSubjColor === c.hex
                                ? 'scale-115 ring-2 ring-offset-1 ring-[var(--ink-primary)] ring-offset-[var(--bg-subtle)]'
                                : 'opacity-75 hover:opacity-100'
                            }`}
                            style={{ backgroundColor: c.hex }}
                          />
                        ))}
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[var(--ink-secondary)]">每周目标（小时）</span>
                        <input
                          type="number"
                          min={1}
                          max={60}
                          value={editSubjGoalHours}
                          onChange={(e) =>
                            setEditSubjGoalHours(Math.max(1, Number(e.target.value) || 1))
                          }
                          className="w-16 px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-center font-mono-num"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="submit"
                          disabled={updateSubjectMutation.isPending}
                          className="flex-1 py-1.5 rounded-lg bg-[var(--accent)] text-white text-xs font-medium"
                        >
                          保存修改
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSubjectId(null)}
                          className="px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--ink-secondary)]"
                        >
                          取消
                        </button>
                      </div>
                    </form>
                  );
                }

                const pct =
                  s.weeklyGoalMinutes > 0
                    ? Math.min(100, Math.round((s.weekMinutes / s.weeklyGoalMinutes) * 100))
                    : 0;
                return (
                  <div
                    key={s.id}
                    className="p-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: s.color }}
                        />
                        <span className="text-sm font-medium truncate">{s.name}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="font-mono-num text-[11px] text-[var(--ink-secondary)] mr-1">
                          本周 {formatMinutesZh(s.weekMinutes)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSubjectId(s.id);
                            setEditSubjName(s.name);
                            setEditSubjColor(s.color);
                            setEditSubjGoalHours(
                              Math.max(1, Math.round(s.weeklyGoalMinutes / 60))
                            );
                          }}
                          title="编辑科目"
                          className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {subjects.length > 1 && (
                          <button
                            type="button"
                            onClick={() => deleteSubjectMutation.mutate(s.id)}
                            title="移除科目"
                            className="p-1 text-[var(--ink-muted)] hover:text-[var(--clay)] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="mt-2 h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${pct}%`, backgroundColor: s.color }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10.5px] text-[var(--ink-muted)] font-mono-num">
                      <span>累计 {formatMinutesZh(s.totalMinutes)}</span>
                      <span>
                        周目标 {Math.round(s.weeklyGoalMinutes / 60)}h ({pct}%)
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Manual Backfill Card */}
          <form onSubmit={handleManualBackfill} className="paper-card rounded-2xl p-5 space-y-3.5">
            <div>
              <h2 className="font-serif-editorial text-lg font-medium flex items-center gap-2">
                <Clock3 className="w-4 h-4 text-[var(--sage)]" />
                手动补录专注
              </h2>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                图书馆离线刷题忘开计时？补记入热力图与统计
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-[var(--ink-muted)] mb-1">科目</label>
                <select
                  value={manualSubjectId || subjects[0]?.id || ''}
                  onChange={(e) => setManualSubjectId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs focus:border-[var(--accent)] focus:outline-none"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[var(--ink-muted)] mb-1">时长（分钟）</label>
                <input
                  type="number"
                  min={5}
                  max={600}
                  value={manualMinutes}
                  onChange={(e) => setManualMinutes(Number(e.target.value) || 25)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs font-mono-num focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[var(--ink-muted)] mb-1">专注日期</label>
              <input
                type="date"
                value={manualDate}
                max={todayDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs font-mono-num focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[var(--ink-muted)] mb-1">简短复盘（选填）</label>
              <input
                type="text"
                value={manualNote}
                onChange={(e) => setManualNote(e.target.value)}
                placeholder="如：复习了高数中值定理证明题"
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-xs focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingManual}
              className="w-full py-2.5 rounded-xl bg-[var(--bg-subtle)] hover:bg-[var(--sage)] hover:text-white border border-[var(--border-hairline)] text-xs font-medium text-[var(--ink-primary)] transition-colors disabled:opacity-50"
            >
              {savingManual ? '正在保存…' : '记入专注统计'}
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
};
