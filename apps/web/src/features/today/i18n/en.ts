export const en = {
  title: 'Today',
  hero: {
    label: 'Your day',
    ring: '{{done}} of {{total}} habits done today',
    done: 'done today',
    perfect: 'Perfect day',
    nothingScheduled: 'Nothing scheduled',
    streak_one: 'day streak',
    streak_other: 'day streak',
    streakLabel_one: '{{count}} perfect day in a row',
    streakLabel_other: '{{count}} perfect days in a row',
    toNext: '{{value}} to level {{next}}',
  },
  morning: {
    title: 'Morning session',
    body: 'Breathe, give thanks, picture the day.',
    begin: 'Begin',
  },
  sections: {
    habits: 'Habits',
    manage: 'Manage',
    notScheduled_one: '{{count}} habit not scheduled today',
    notScheduled_other: '{{count}} habits not scheduled today',
    tasks: 'Tasks due',
  },
  tasks: {
    empty: 'No tasks due. They come from your goals.',
    dueToday: 'Today',
    overdue: 'Overdue',
    overdueSince: 'Since {{day}}',
  },
  empty: {
    title: 'Your day starts here',
    body: 'Add the first habit and it appears here on every day it is scheduled, ready to be checked.',
    action: 'Create a habit',
    restDay: 'Nothing is scheduled for today. A day off neither breaks nor extends a streak.',
  },
  perfectDayToast: 'Perfect day. +{{value}} XP',
};

export type TodayDictionary = typeof en;
