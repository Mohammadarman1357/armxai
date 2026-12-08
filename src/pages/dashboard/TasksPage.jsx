import { CheckCircle2, Circle, Clock, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog.jsx';
import {
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Skeleton,
  Tabs,
  Textarea,
} from '../../components/ui/Primitives.jsx';
import { apiFetch } from '../../lib/api.js';

export function TasksPage() {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState('medium');
  const [category, setCategory] = useState('General');
  const [creating, setCreating] = useState(false);

  const [goal, setGoal] = useState('');
  const [timeframe, setTimeframe] = useState('2 weeks');
  const [planCategory, setPlanCategory] = useState('Project Plan');
  const [generating, setGenerating] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadTasks = async () => {
    try {
      const res = await apiFetch('/api/tasks');
      setTasks(res.tasks);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load tasks.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, []);

  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (!title.trim() || creating) return;
    setCreating(true);
    try {
      const res = await apiFetch('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          priority,
          category: category.trim() || 'General',
        }),
      });
      setTasks((prev) => [res.task, ...prev]);
      setTitle('');
      toast.success('Task added.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add task.');
    } finally {
      setCreating(false);
    }
  };

  const handleGeneratePlan = async (e) => {
    e.preventDefault();
    if (!goal.trim() || generating) return;
    setGenerating(true);
    try {
      const res = await apiFetch('/api/tasks/generate', {
        method: 'POST',
        body: JSON.stringify({
          goal: goal.trim(),
          timeframe: timeframe.trim() || '2 weeks',
          category: planCategory.trim() || 'Project Plan',
          saveDirectly: true,
        }),
      });
      setTasks((prev) => [...res.tasks, ...prev]);
      setGoal('');
      toast.success(`Generated ${res.tasks.length} tasks from your goal.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate plan.');
    } finally {
      setGenerating(false);
    }
  };

  const handleStatusChange = async (task, nextStatus) => {
    try {
      const res = await apiFetch(`/api/tasks/${encodeURIComponent(task.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? res.task : t)));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update task.');
    }
  };

  const handleDeleteTask = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/tasks/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
      });
      setTasks((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      setDeleteTarget(null);
      toast.success('Task deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete task.');
    }
  };

  const visibleTasks =
    filter === 'all' ? tasks : tasks.filter((t) => t.status === filter);

  return (
    <DashboardLayout title="Task Planner">
      <div className="mx-auto max-w-6xl space-y-6 p-6 md:p-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* AI Goal Breakdown */}
          <Card className="p-6 lg:col-span-6">
            <form onSubmit={handleGeneratePlan} className="space-y-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-blue-500" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  AI Goal Breakdown
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Describe a project, study plan, or milestone to generate structured tasks.
              </p>
              <Textarea
                required
                rows={3}
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="e.g., Launch customer onboarding documentation and video walkthroughs..."
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  type="text"
                  value={timeframe}
                  onChange={(e) => setTimeframe(e.target.value)}
                  placeholder="Timeframe (e.g. 2 weeks)"
                />
                <Input
                  type="text"
                  value={planCategory}
                  onChange={(e) => setPlanCategory(e.target.value)}
                  placeholder="Category"
                />
              </div>
              <Button
                type="submit"
                className="w-full"
                disabled={generating || !goal.trim()}
              >
                {generating ? 'Armx is planning...' : 'Generate Task Plan'}
              </Button>
            </form>
          </Card>

          {/* Manual Task Creator */}
          <Card className="p-6 lg:col-span-6">
            <form onSubmit={handleCreateTask} className="space-y-4">
              <div className="flex items-center gap-2">
                <Plus className="h-4 w-4 text-blue-500" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Add Single Task
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Quickly capture an action item with priority and category.
              </p>
              <Input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Task title..."
              />
              <div className="grid grid-cols-2 gap-3">
                <Select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                >
                  <option value="low">Low Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="high">High Priority</option>
                </Select>
                <Input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Category"
                />
              </div>
              <Button
                type="submit"
                variant="secondary"
                className="w-full"
                disabled={creating || !title.trim()}
              >
                {creating ? 'Adding...' : 'Add Task'}
              </Button>
            </form>
          </Card>
        </div>

        {/* Task List & Filter */}
        <Card className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-white/[0.08]">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Tasks ({visibleTasks.length})
            </h3>
            <Tabs
              activeId={filter}
              onChange={setFilter}
              tabs={[
                { id: 'all', label: 'All', count: tasks.length },
                { id: 'todo', label: 'To Do', count: tasks.filter((t) => t.status === 'todo').length },
                {
                  id: 'in_progress',
                  label: 'In Progress',
                  count: tasks.filter((t) => t.status === 'in_progress').length,
                },
                { id: 'done', label: 'Done', count: tasks.filter((t) => t.status === 'done').length },
              ]}
            />
          </div>

          {loading ? (
            <div className="mt-4 space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : visibleTasks.length === 0 ? (
            <EmptyState
              className="mt-4 py-10"
              icon={CheckCircle2}
              title="No tasks match this filter"
              description="Generate a structured plan above or capture a quick action item."
            />
          ) : (
            <ul className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
              {visibleTasks.map((task) => {
                const StatusIcon =
                  task.status === 'done'
                    ? CheckCircle2
                    : task.status === 'in_progress'
                      ? Clock
                      : Circle;
                const nextStatus =
                  task.status === 'todo'
                    ? 'in_progress'
                    : task.status === 'in_progress'
                      ? 'done'
                      : 'todo';
                return (
                  <li key={task.id} className="flex items-start justify-between gap-4 py-4">
                    <div className="flex min-w-0 items-start gap-3">
                      <button
                        type="button"
                        onClick={() => handleStatusChange(task, nextStatus)}
                        title="Cycle status"
                        className={`mt-0.5 shrink-0 ${
                          task.status === 'done'
                            ? 'text-emerald-500'
                            : task.status === 'in_progress'
                              ? 'text-amber-500'
                              : 'text-slate-400 hover:text-blue-500'
                        }`}
                      >
                        <StatusIcon className="h-5 w-5" />
                      </button>
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium ${
                            task.status === 'done'
                              ? 'line-through text-slate-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {task.title}
                        </p>
                        {task.description && (
                          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                            {task.description}
                          </p>
                        )}
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          <span>{task.category}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              task.priority === 'high'
                                ? 'text-red-500'
                                : task.priority === 'medium'
                                  ? 'text-amber-500'
                                  : 'text-slate-400'
                            }
                          >
                            {task.priority} priority
                          </span>
                          {task.dueDate && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">{task.dueDate}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Select
                        aria-label={`Status for ${task.title}`}
                        value={task.status}
                        onChange={(e) => handleStatusChange(task, e.target.value)}
                        className="h-8 py-1 text-xs"
                      >
                        <option value="todo">To Do</option>
                        <option value="in_progress">In Progress</option>
                        <option value="done">Done</option>
                      </Select>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(task)}
                        aria-label={`Delete ${task.title}`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-500/10 hover:text-red-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete task"
        description={`Remove "${deleteTarget?.title}" from your task planner?`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDeleteTask}
        onCancel={() => setDeleteTarget(null)}
      />
    </DashboardLayout>
  );
}
