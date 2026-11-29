import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { cn } from '@/lib/utils';

interface ScheduledTask {
  id: string;
  title: string;
  description: string;
  assigned_agent_id: string;
  scheduled_date: string;
  scheduled_time: string;
  sim_day: number;
  duration_mins: number;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  category: string;
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
}

interface CalendarPageProps {
  refreshTick: number;
  canManage: boolean;
  appMode?: string;
  onRefreshShell: () => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const PRIORITY_STYLE: Record<string, string> = {
  LOW: 'border-slate-700 bg-slate-800/60 text-slate-300',
  MEDIUM: 'border-cyan-500/35 bg-cyan-500/10 text-cyan-200',
  HIGH: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
  CRITICAL: 'border-red-500/40 bg-red-500/10 text-red-200',
};

function fmtIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const CalendarPage: React.FC<CalendarPageProps> = ({
  refreshTick,
  canManage,
  appMode = 'PRODUCTION',
  onRefreshShell,
}) => {
  const todayStr = fmtIsoDate(new Date());
  const [viewMonth, setViewMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [tasks, setTasks] = useState<ScheduledTask[]>([]);
  const [agents, setAgents] = useState<Array<{ id: string; codename: string; role: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    assigned_agent_id: 'CEO-001',
    scheduled_date: todayStr,
    scheduled_time: '09:00',
    duration_mins: 60,
    priority: 'MEDIUM' as 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL',
    category: 'OPERATIONS',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/calendar/tasks');
      setTasks(res.tasks || []);
      setAgents(res.agents || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshTick]);

  const calendarCells = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ dateStr: string; dayNum: number; inMonth: boolean }> = [];

    for (let i = startOffset - 1; i >= 0; i--) {
      const d = new Date(year, month, -i);
      cells.push({ dateStr: fmtIsoDate(d), dayNum: d.getDate(), inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(year, month, d);
      cells.push({ dateStr: fmtIsoDate(dt), dayNum: d, inMonth: true });
    }
    while (cells.length % 7 !== 0) {
      const idx = cells.length - (startOffset + daysInMonth) + 1;
      const dt = new Date(year, month + 1, idx);
      cells.push({ dateStr: fmtIsoDate(dt), dayNum: dt.getDate(), inMonth: false });
    }
    return cells;
  }, [viewMonth]);

  const tasksByDate = useMemo(() => {
    const map: Record<string, ScheduledTask[]> = {};
    for (const t of tasks) {
      if (!map[t.scheduled_date]) map[t.scheduled_date] = [];
      map[t.scheduled_date].push(t);
    }
    return map;
  }, [tasks]);

  const selectedDayTasks = tasksByDate[selectedDate] || [];
  const isProdIdle = appMode === 'PRODUCTION' && tasks.length === 0;

  const handleOpenCreate = (dateOverride?: string) => {
    setForm((f) => ({
      ...f,
      scheduled_date: dateOverride || selectedDate,
      title: '',
      description: '',
    }));
    setShowCreate(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setBusy(true);
    try {
      await apiFetch('/api/calendar/tasks', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setShowCreate(false);
      setSelectedDate(form.scheduled_date);
      await load();
      onRefreshShell();
    } catch (err) {
      console.error(err);
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (taskId: string, status: ScheduledTask['status']) => {
    try {
      await apiFetch(`/api/calendar/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await load();
      onRefreshShell();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (taskId: string) => {
    try {
      await apiFetch(`/api/calendar/tasks/${taskId}`, { method: 'DELETE' });
      await load();
      onRefreshShell();
    } catch (err) {
      console.error(err);
    }
  };

  const monthLabel = viewMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-[22px] font-semibold leading-tight text-white">Task calendar</h1>
          <span className="rounded-md border border-slate-800 bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] text-slate-400">
            {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-slate-800 bg-slate-900/70 p-0.5">
            <button
              type="button"
              onClick={() => setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Previous month"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="min-w-32 text-center text-xs font-semibold text-slate-200 px-2">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={() => setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Next month"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const now = new Date();
              setViewMonth(new Date(now.getFullYear(), now.getMonth(), 1));
              setSelectedDate(fmtIsoDate(now));
            }}
            className="h-9 rounded-xl border border-slate-800 bg-slate-900/70 px-3 text-xs font-medium text-slate-300 hover:border-slate-600"
          >
            Today
          </button>

          {canManage && (
            <button
              type="button"
              onClick={() => handleOpenCreate()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors"
            >
              <Plus className="size-3.5" /> Schedule Task
            </button>
          )}
        </div>
      </div>

      {/* Main Split: Calendar Grid + Day Agenda */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Monthly Grid */}
        <div className="xl:col-span-2 autoget-card rounded-2xl p-4">
          <div className="grid grid-cols-7 gap-1.5 mb-2">
            {WEEKDAYS.map((w) => (
              <div key={w} className="text-center font-mono text-[11px] uppercase tracking-wider text-slate-500 py-1">
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell) => {
              const dayTasks = tasksByDate[cell.dateStr] || [];
              const isSelected = cell.dateStr === selectedDate;
              const isToday = cell.dateStr === todayStr;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr)}
                  className={cn(
                    'min-h-[88px] rounded-xl border p-2 text-left flex flex-col justify-between transition-colors',
                    isSelected
                      ? 'border-cyan-500/60 bg-cyan-500/10'
                      : cell.inMonth
                      ? 'border-slate-800/90 bg-slate-900/40 hover:border-slate-700'
                      : 'border-slate-900 bg-slate-950/30 opacity-45 hover:opacity-75',
                  )}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={cn(
                        'font-mono text-xs font-semibold',
                        isToday
                          ? 'flex size-6 items-center justify-center rounded-full bg-cyan-500 text-slate-950'
                          : isSelected
                          ? 'text-cyan-300'
                          : 'text-slate-300',
                      )}
                    >
                      {cell.dayNum}
                    </span>
                    {dayTasks.length > 0 && (
                      <span className="font-mono text-[10px] text-slate-400">{dayTasks.length}</span>
                    )}
                  </div>

                  <div className="mt-1.5 space-y-1 w-full">
                    {dayTasks.slice(0, 2).map((t) => (
                      <div
                        key={t.id}
                        className={cn(
                          'truncate rounded px-1.5 py-0.5 text-[10px] font-medium border',
                          t.status === 'COMPLETED'
                            ? 'border-slate-800 bg-slate-900 text-slate-500 line-through'
                            : isProdIdle
                            ? 'border-slate-700 bg-slate-800 text-slate-200'
                            : PRIORITY_STYLE[t.priority] || PRIORITY_STYLE.MEDIUM,
                        )}
                        title={`${t.scheduled_time} ${t.title}`}
                      >
                        {t.scheduled_time} {t.title}
                      </div>
                    ))}
                    {dayTasks.length > 2 && (
                      <div className="text-[10px] font-mono text-slate-500 px-1">
                        +{dayTasks.length - 2} more
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Agenda & Upcoming */}
        <div className="autoget-card rounded-2xl p-5 flex flex-col space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <CalendarDays className="size-4 text-slate-400" />
                {selectedDate}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {selectedDayTasks.length} scheduled {selectedDayTasks.length === 1 ? 'task' : 'tasks'}
              </div>
            </div>
            {canManage && (
              <button
                type="button"
                onClick={() => handleOpenCreate(selectedDate)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-slate-500"
              >
                + Add
              </button>
            )}
          </div>

          {loading ? (
            <div className="py-10 text-center text-xs text-slate-500">Loading tasks…</div>
          ) : selectedDayTasks.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-5 text-center space-y-2">
              <p className="text-xs text-slate-400">
                {isProdIdle ? 'No tasks scheduled yet.' : `No tasks on ${selectedDate}.`}
              </p>
              {canManage && (
                <button
                  type="button"
                  onClick={() => handleOpenCreate(selectedDate)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500"
                >
                  Schedule a task
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5 overflow-y-auto max-h-[420px] pr-1">
              {selectedDayTasks.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className={cn('text-xs font-semibold', t.status === 'COMPLETED' ? 'text-slate-500 line-through' : 'text-white')}>
                        {t.title}
                      </div>
                      {t.description && (
                        <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{t.description}</p>
                      )}
                    </div>
                    <span className={cn('shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] border', PRIORITY_STYLE[t.priority])}>
                      {t.priority}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] font-mono text-slate-400">
                    <span className="flex items-center gap-1">
                      <Clock className="size-3" /> {t.scheduled_time} ({t.duration_mins}m) · {t.assigned_agent_id}
                    </span>

                    {canManage && (
                      <div className="flex items-center gap-1.5">
                        {t.status !== 'COMPLETED' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(t.id, 'COMPLETED')}
                            title="Mark completed"
                            className="rounded p-1 text-slate-400 hover:bg-emerald-500/15 hover:text-emerald-300"
                          >
                            <CheckCircle2 className="size-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(t.id)}
                          title="Delete task"
                          className="rounded p-1 text-slate-400 hover:bg-red-500/15 hover:text-red-300"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Upcoming summary */}
          {tasks.length > 0 && (
            <div className="border-t border-slate-800 pt-3">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mb-2">
                Upcoming ({tasks.filter((t) => t.status !== 'COMPLETED').length} open)
              </div>
              <div className="space-y-1.5">
                {tasks
                  .filter((t) => t.status !== 'COMPLETED')
                  .slice(0, 4)
                  .map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedDate(t.scheduled_date)}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/50 px-2.5 py-1.5 text-left text-[11px] hover:border-slate-700"
                    >
                      <span className="truncate text-slate-200">{t.title}</span>
                      <span className="ml-2 shrink-0 font-mono text-slate-500">{t.scheduled_date}</span>
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Create Task Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#111318] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Schedule New Task</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="text-slate-400 hover:text-white">
                <X className="size-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-400">Task Title</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Review Stripe payouts & VAT ledger"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-cyan-500 focus:outline-none"
                autoFocus
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-400">Description</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Optional instructions for the assigned agent..."
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Date</label>
                <input
                  type="date"
                  required
                  value={form.scheduled_date}
                  onChange={(e) => setForm((f) => ({ ...f, scheduled_date: e.target.value }))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Time</label>
                <input
                  type="time"
                  required
                  value={form.scheduled_time}
                  onChange={(e) => setForm((f) => ({ ...f, scheduled_time: e.target.value }))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white focus:border-cyan-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Assign Agent</label>
                <select
                  value={form.assigned_agent_id}
                  onChange={(e) => setForm((f) => ({ ...f, assigned_agent_id: e.target.value }))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white focus:border-cyan-500 focus:outline-none"
                >
                  {(agents.length > 0
                    ? agents
                    : [
                        { id: 'CEO-001', codename: 'CEO-001' },
                        { id: 'GROWTH-001', codename: 'GROWTH-001' },
                        { id: 'DELIVERY-001', codename: 'DELIVERY-001' },
                        { id: 'RESOURCE-001', codename: 'RESOURCE-001' },
                        { id: 'FINANCE-001', codename: 'FINANCE-001' },
                        { id: 'SECURITY-001', codename: 'SECURITY-001' },
                        { id: 'INTELLIGENCE-001', codename: 'INTELLIGENCE-001' },
                        { id: 'TAX-001', codename: 'TAX-001' },
                      ]
                  ).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.id}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Priority</label>
                <select
                  value={form.priority}
                  onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value as ScheduledTask['priority'] }))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-cyan-500 focus:outline-none"
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="CRITICAL">Critical</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-xl border border-slate-700 px-4 py-2 text-xs text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60"
              >
                {busy ? 'Saving…' : 'Save Task'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
