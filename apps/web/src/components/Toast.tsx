import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';
import { useToastStore, type ToastTone } from '../store/useToastStore';

const TONE_META: Record<ToastTone, { icon: React.ComponentType<{ className?: string }>; color: string }> = {
  success: { icon: CheckCircle2, color: 'text-[var(--sage)]' },
  warning: { icon: AlertTriangle, color: 'text-[var(--ochre)]' },
  error: { icon: XCircle, color: 'text-[var(--clay)]' },
  info: { icon: Info, color: 'text-[var(--accent)]' },
};

export const ToastContainer: React.FC = () => {
  const items = useToastStore((s) => s.items);
  const dismiss = useToastStore((s) => s.dismiss);

  return (
    <div
      className="fixed top-4 right-4 z-[80] flex flex-col gap-2 max-w-[calc(100vw-2rem)] sm:max-w-sm pointer-events-none"
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {items.map((item) => {
          const meta = TONE_META[item.tone];
          const Icon = meta.icon;
          return (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className="pointer-events-auto paper-card-elevated rounded-xl px-3.5 py-2.5 flex items-center gap-2.5 text-[13.5px] text-[var(--ink-primary)]"
            >
              <Icon className={`w-4 h-4 shrink-0 ${meta.color}`} />
              <span className="flex-1 leading-snug">{item.text}</span>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="p-0.5 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)] transition-colors"
                aria-label="关闭提示"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
