import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ArrowRight, Sparkles, Sun, Moon, KeyRound } from 'lucide-react';
import { DEFAULT_USER_SETTINGS, getDefaultKaoyanExam } from '@yespomo/shared';
import { BrandMark } from '../components/BrandMark';
import { api, ApiError } from '../lib/api';
import { applyAppearanceToDom } from '../lib/appearance';
import { useTheme } from '../lib/theme';
import { useAuthStore } from '../store/useAuthStore';
import { toast } from '../store/useToastStore';

type AuthMode = 'login' | 'register';

export const AuthPage: React.FC = () => {
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);
  const { isDark, toggleLightDark } = useTheme();
  const defaultExam = getDefaultKaoyanExam();

  const [mode, setMode] = useState<AuthMode>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [targetSchool, setTargetSchool] = useState('');
  const [examDate, setExamDate] = useState(defaultExam.examDate);
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: api.health,
    staleTime: 300_000,
    retry: false,
  });

  // Reset any previous user's custom accent / frosted card attributes cleanly on /auth
  useEffect(() => {
    applyAppearanceToDom(DEFAULT_USER_SETTINGS, isDark);
  }, [isDark]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        const res = await api.login({ identifier: identifier.trim(), password });
        setAuth(res.token, res.user);
        toast.success(`欢迎回来，${res.user.displayName}`);
        navigate('/', { replace: true });
      } else {
        const res = await api.register({
          username: username.trim(),
          email: email.trim(),
          password,
          displayName: displayName.trim() || undefined,
          examName: defaultExam.examName,
          examDate,
          targetSchool: targetSchool.trim() || undefined,
          inviteCode: inviteCode.trim() || undefined,
        });
        setAuth(res.token, res.user);
        toast.success('账号已创建，已为你准备好考研四科');
        navigate('/', { replace: true });
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : '操作失败，请稍后重试';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await api.login({ identifier: 'demo', password: 'yespomo123' });
      setAuth(res.token, res.user);
      toast.success('已进入体验账号，祝备考顺利');
      navigate('/', { replace: true });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : '体验账号登录失败';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex flex-col">
      {/* Subtle Top Bar */}
      <header className="px-6 py-4 flex items-center justify-between max-w-5xl w-full mx-auto">
        <div className="flex items-center gap-2.5">
          <BrandMark size={30} />
          <span className="font-serif-editorial text-xl font-medium tracking-[-0.02em]">
            YESpomo
          </span>
        </div>
        <button
          type="button"
          onClick={toggleLightDark}
          aria-label="切换明暗主题"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors"
        >
          {isDark ? (
            <>
              <Sun className="w-3.5 h-3.5 text-[var(--accent)]" />
              日间羊皮纸
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
              深焙暖炭
            </>
          )}
        </button>
      </header>

      {/* Main Centered Editorial Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28 }}
          className="w-full max-w-[440px]"
        >
          <div className="text-center mb-7">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-medium mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              温润克制的考研专注空间
            </div>
            <h1 className="font-serif-editorial text-3xl sm:text-[34px] font-medium tracking-[-0.02em] text-[var(--ink-primary)]">
              沉静落笔，日日精进
            </h1>
            <p className="text-sm text-[var(--ink-secondary)] mt-2">
              番茄节律、白噪音书桌时钟与考研复盘，多端云同步
            </p>
          </div>

          <div className="paper-card-elevated rounded-2xl p-6 sm:p-7">
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                }}
                className={`py-2 rounded-lg text-sm font-medium transition-colors ${
                  mode === 'login'
                    ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                登录账号
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg(null);
                }}
                className={`py-2 rounded-lg text-sm font-medium transition-colors ${
                  mode === 'register'
                    ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                创建新账号
              </button>
            </div>

            {errorMsg && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-[var(--clay-soft)] border border-[var(--clay)]/20 text-[var(--clay)] text-xs leading-relaxed">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'login' ? (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                      用户名或邮箱
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="输入用户名或邮箱"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm text-[var(--ink-primary)] transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                      密码
                    </label>
                    <input
                      type="password"
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="输入密码"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm text-[var(--ink-primary)] transition-colors"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                        用户名
                      </label>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="字母/数字，如 linwei"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm text-[var(--ink-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                        称呼 / 昵称
                      </label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="选填，如 小林"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm text-[var(--ink-primary)]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                      邮箱
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm text-[var(--ink-primary)]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                      密码（至少 6 位）
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="设置登录密码"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm text-[var(--ink-primary)]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                        初试日期
                      </label>
                      <input
                        type="date"
                        value={examDate}
                        onChange={(e) => setExamDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm font-mono-num text-[var(--ink-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                        目标院校 / 专业
                      </label>
                      <input
                        type="text"
                        value={targetSchool}
                        onChange={(e) => setTargetSchool(e.target.value)}
                        placeholder="选填，可随时修改"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm text-[var(--ink-primary)]"
                      />
                    </div>
                  </div>

                  {health?.inviteRequired && (
                    <div>
                      <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                        <KeyRound className="w-3.5 h-3.5 text-[var(--accent)]" />
                        内测邀请码
                      </label>
                      <input
                        type="text"
                        required
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value)}
                        placeholder="请输入邀请码"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] focus:border-[var(--accent)] focus:outline-none text-sm font-mono-num text-[var(--ink-primary)]"
                      />
                    </div>
                  )}
                </>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium transition-colors disabled:opacity-55"
              >
                {submitting ? '正在进入…' : mode === 'login' ? '进入专注空间' : '开启备考之旅'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Quick Demo Account Entry (shown only when backend enables demo seed) */}
            {health?.demoEnabled && (
              <div className="mt-5 pt-5 border-t border-[var(--border-hairline)] flex items-center justify-between gap-3">
                <div className="text-xs text-[var(--ink-muted)]">
                  想先逛逛？内置考研演示数据
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDemoLogin()}
                  className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface-hover)] text-xs font-medium text-[var(--ink-primary)] transition-colors shrink-0"
                >
                  一键体验 demo
                </button>
              </div>
            )}
          </div>

          <p className="text-center text-[11.5px] text-[var(--ink-muted)] mt-6">
            YES 家族 · 与 YESword 同一套温润极简体验
          </p>
        </motion.div>
      </main>
    </div>
  );
};
