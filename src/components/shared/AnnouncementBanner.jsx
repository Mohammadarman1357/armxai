import { AlertTriangle, Info, Wrench, X } from 'lucide-react';
import { useState } from 'react';

export function AnnouncementBanner({ announcements = [], maintenanceMode = false }) {
  const [dismissedIds, setDismissedIds] = useState([]);

  const items = [];
  if (maintenanceMode) {
    items.push({
      id: '__maintenance',
      title: 'Scheduled Maintenance Active',
      message:
        'Armx AI workspace mutations and generations are temporarily paused for non-admin users while maintenance is in progress.',
      type: 'maintenance',
      dismissible: false,
    });
  }

  for (const ann of announcements) {
    if (!dismissedIds.includes(ann.id)) {
      items.push({ ...ann, dismissible: true });
    }
  }

  if (items.length === 0) return null;

  return (
    <div className="space-y-2">
      {items.map((item) => {
        const isWarn = item.type === 'warning' || item.type === 'maintenance';
        const Icon =
          item.type === 'maintenance' ? Wrench : item.type === 'warning' ? AlertTriangle : Info;
        return (
          <div
            key={item.id}
            className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs ${
              isWarn
                ? 'border-amber-500/30 bg-amber-500/8 text-amber-800 dark:text-amber-300'
                : 'border-blue-500/30 bg-blue-500/8 text-blue-800 dark:text-blue-300'
            }`}
          >
            <div className="flex min-w-0 items-start gap-2.5">
              <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div className="min-w-0">
                <span className="font-semibold">{item.title}: </span>
                <span className="opacity-90">{item.message}</span>
              </div>
            </div>
            {item.dismissible && (
              <button
                type="button"
                onClick={() => setDismissedIds((prev) => [...prev, item.id])}
                aria-label="Dismiss announcement"
                className="shrink-0 rounded p-0.5 opacity-70 transition-opacity hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
