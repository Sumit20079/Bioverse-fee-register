// What the assistant knows about the app itself. Plain JS with no browser-only code, so the server can read it too.
// Each entry: words that point to it, and a short answer. Keep answers true to what the screens really say.

export const HELP = [
  {
    id: 'overview',
    title: 'Overview',
    words: ['overview', 'home screen tab', 'main screen', 'first tab'],
    text: 'Overview is the home screen: the month at a glance (collected, still due, how many have paid), your batches, and Tools such as Import students, Admissions, Report and Recently deleted. The arrows by the month name switch months.',
  },
  {
    id: 'batches-tab',
    title: 'Batches tab',
    words: ['batches tab', 'batch list', 'what is a batch', 'what are batches'],
    text: 'Batches lists every batch with its fee and how many have paid this month. Open one to see its students, mark payments, add students or open its tests. Press and hold a batch for edit and delete.',
  },
  {
    id: 'mark-paid',
    title: 'Record a payment',
    words: ['mark paid', 'record payment', 'record a payment', 'received fee', 'give fee', 'pay fee', 'enter payment', 'add payment', 'collect fee', 'mark as paid', 'paid button'],
    text: 'Open the student (Batches → the batch, or the Search tab) and tap Mark paid. Pick the month, check the amount and date, then save. Part payments: enter only what was given and the balance stays on the Due list until it is settled.',
  },
  {
    id: 'part-payment',
    title: 'Part payments',
    words: ['part payment', 'partial', 'instalment', 'installment', 'half fee', 'balance', 'paid some', 'less amount'],
    text: 'In Mark paid, type the amount that was actually given instead of the full fee. The student shows as part-paid and the balance stays on the Due list. Add the next instalment the same way; once the total reaches the fee the month is settled.',
  },
  {
    id: 'receipt',
    title: 'Receipts',
    words: ['receipt', 'whatsapp receipt', 'send receipt', 'proof of payment'],
    text: 'After saving a payment you can send a receipt on WhatsApp. If the parent has joined the Telegram bot, the bot sends the receipt automatically (Settings → Telegram reminders has the switch).',
  },
  {
    id: 'add-student',
    title: 'Add a student',
    words: ['add student', 'new student', 'enrol', 'enroll', 'admit student', 'create student', 'join student'],
    text: 'Open a batch (Batches tab) and tap the + button, or use the + on the Overview. Fill the name, phone numbers and the month they joined. To add many at once, use Import students on the Overview.',
  },
  {
    id: 'import',
    title: 'Import students',
    words: ['import', 'bulk add', 'many students', 'excel', 'csv', 'spreadsheet upload'],
    text: 'On the Overview, tap Import students to add a whole list at once from a file. Check the preview before confirming.',
  },
  {
    id: 'add-batch',
    title: 'Add a batch',
    words: ['add batch', 'new batch', 'create batch', 'make batch', 'new class'],
    text: 'On the Overview or the Batches tab tap New batch, then enter its name and monthly fee. Changing a fee later applies from the month you choose; earlier months keep the old fee.',
  },
  {
    id: 'change-fee',
    title: 'Change a fee',
    words: ['change fee', 'edit fee', 'fee increase', 'update fee', 'raise fee', 'fee change', 'different fee'],
    text: 'Press and hold the batch (or use its ⋯ menu) and choose edit. Set the new fee and the month it starts from. Months before that keep the old fee, so past records never change.',
  },
  {
    id: 'move',
    title: 'Move students to another batch',
    words: ['move student', 'change batch', 'shift batch', 'transfer', 'another batch', 'switch batch', 'move to'],
    text: 'Press and hold a student and choose Move to another batch. You pick the month the move starts; earlier months stay in the old batch. To move many students, press and hold one, choose Select, tick the rest, then Move.',
  },
  {
    id: 'delete-restore',
    title: 'Delete and bring back',
    words: ['delete', 'remove student', 'deleted by mistake', 'recently deleted', 'undo delete', 'recover', 'bin', 'trash', 'bring back'],
    text: 'Deleted students and batches wait in Settings → Recently deleted. You can bring them back from there until you empty it. Deleted applications also offer an Undo right after deleting.',
  },
  {
    id: 'backup',
    title: 'Backups',
    words: ['backup', 'back up', 'download backup', 'save data', 'safe data', 'export data', 'nightly'],
    text: 'Every night around 2 AM the app saves a full backup to a private folder and sends the file to your Telegram. It includes students, payments, batches, applications, tests and marks. Settings → Nightly backup has the switches (send to Telegram, how many days to keep) and Back up now. Download backup saves a file to your phone.',
  },
  {
    id: 'restore',
    title: 'Restore from a backup',
    words: ['restore', 'lost data', 'data missing', 'get back data', 'recover data', 'import backup'],
    text: 'Settings → Restore from backup, then choose a backup file. It only adds back what is missing; nothing you have today is changed or deleted, so it is safe to try.',
  },
  {
    id: 'telegram',
    title: 'Telegram reminders',
    words: ['telegram', 'bot', 'reminder', 'remind parents', 'automatic reminder', 'connect parent'],
    text: 'Each student has a personal Telegram link. When a parent opens it and presses Start, they get free automatic reminders, receipts and announcements. Settings → Telegram reminders lets you pick manual, monthly or repeating reminders and send one now.',
  },
  {
    id: 'remind-all',
    title: 'Remind everyone who owes',
    words: ['remind everyone', 'remind all', 'send reminders', 'whatsapp reminder', 'reminder to all', 'message all'],
    text: 'Open the Due tab and tap Remind everyone. It goes through the students one by one with a ready WhatsApp message (Send next), and remembers who you already reminded today.',
  },
  {
    id: 'announce',
    title: 'Announcements',
    words: ['announcement', 'announce', 'notice', 'broadcast', 'message parents'],
    text: 'Settings → Announcement sends one message to every connected parent, or only one batch, through the Telegram bot.',
  },
  {
    id: 'claims',
    title: 'Payment claims',
    words: ['claim', 'i have paid', 'parent says paid', 'screenshot'],
    text: 'When a parent presses "I’ve paid" in the bot (or sends a screenshot) it appears under Settings → Payment claims. You check it and record the payment yourself; nothing is marked paid automatically.',
  },
  {
    id: 'messages',
    title: 'Parent messages',
    words: ['parent message', 'reply to parent', 'messages from parents', 'inbox'],
    text: 'What parents type to the bot appears in Settings → Parent messages. Open a conversation to reply from the app, and use the bin icons to delete a conversation or a single message.',
  },
  {
    id: 'admissions',
    title: 'Admissions',
    words: ['admission', 'application', 'applicant', 'admission form', 'enquiry', 'new admission'],
    text: 'Applications from the public form land in Overview → Admissions. Open one to see everything, change its status, edit, or enrol the student into a batch. Filters and Select (long press) help with many at once, and Download saves them as a spreadsheet.',
  },
  {
    id: 'marksheet',
    title: 'Marksheets',
    words: ['marksheet', 'marks sheet', 'result photo', 'previous result'],
    text: 'Marksheet photos and PDFs from the form open inside each application. The nightly backup also sends each one to your Telegram once.',
  },
  {
    id: 'exams',
    title: 'Tests and marks',
    words: ['test', 'exam', 'marks', 'score', 'result', 'unit test'],
    text: 'Open a batch and tap Tests to add a test with total marks, then enter each student’s score (or mark absent). You can delete a test with its bin icon, and results can be sent to parents on Telegram.',
  },
  {
    id: 'collected',
    title: 'Collected tab',
    words: ['collected tab', 'collection', 'what is collected', 'income', 'earnings'],
    text: 'The Collected tab shows money received by the day it came in: Today, Week, Month or Year, with a split by batch. Use the arrows to look at earlier periods.',
  },
  {
    id: 'due-tab',
    title: 'Due tab',
    words: ['due tab', 'due list', 'dues', 'what is due', 'overdue'],
    text: 'The Due tab lists everyone who still owes fees up to the month you are viewing, oldest dues first. The badge on the tab is the number of students who owe.',
  },
  {
    id: 'swipe',
    title: 'Swipe and long-press',
    words: ['swipe', 'long press', 'press and hold', 'shortcut', 'menu'],
    text: 'Inside a batch, swipe a student row right to mark paid, left for the menu. Press and hold a student or batch for more (edit, move, history, select, delete). The ⋯ button does the same.',
  },
  {
    id: 'history',
    title: 'Payment history',
    words: ['history', 'past payments', 'previous payments', 'payment record'],
    text: 'Press and hold a student and choose Payment history to see every payment, and every batch move, with dates.',
  },
  {
    id: 'search',
    title: 'Search',
    words: ['search', 'find student', 'look up'],
    text: 'The Search tab finds a student by name or phone number across all batches.',
  },
  {
    id: 'offline',
    title: 'Working offline',
    words: ['offline', 'no internet', 'sync', 'no network', 'synced'],
    text: 'The register works without internet. Changes are saved on the phone and sync when you are back online (Settings → Sync now shows the status). Admissions, tests and parent messages need internet.',
  },
  {
    id: 'lock',
    title: 'App lock',
    words: ['lock', 'pin', 'password', 'secure', 'protect'],
    text: 'Settings → App lock asks for a PIN whenever the app opens.',
  },
  {
    id: 'appearance',
    title: 'Appearance',
    words: ['dark mode', 'theme', 'colour', 'color', 'appearance', 'look'],
    text: 'Settings → Appearance changes colours, dark mode and outlines. They are saved on each device separately.',
  },
  {
    id: 'install',
    title: 'Home screen',
    words: ['install', 'home screen', 'app icon', 'add to home'],
    text: 'Open the app in Chrome, tap the ⋮ menu, then "Add to Home screen" (or "Install app"). It opens like a normal app after that.',
  },
  {
    id: 'report',
    title: 'Reports',
    words: ['report', 'monthly report', 'summary'],
    text: 'Overview → Report shows the month at a glance. On Telegram you can also get a monthly summary sent to you (Settings → Telegram reminders).',
  },
  {
    id: 'month',
    title: 'Switching months',
    words: ['change month', 'other month', 'previous month', 'last month view', 'month arrows'],
    text: 'Use the arrows beside the month name at the top of the Overview to look at any month. Everything (paid, due, collected) follows the month you are viewing.',
  },
];

const clean = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

// "deleted", "deleting" and "delete" should all match: cut common endings from longer words.
const stem = (t) => (t.length > 4 ? t.replace(/(ing|ed|es|s|e)$/, '') : t);
const stemmed = (s) => ` ${clean(s).split(' ').map(stem).join(' ')} `;


// Best matching help entries for a question (best first). Empty when nothing is close.
export function helpMatches(question, limit = 2) {
  const q = stemmed(question);
  const scored = [];
  for (const e of HELP) {
    let score = 0;
    let loose = 0; // words present but not side by side: only the best one counts
    for (const w of e.words) {
      const k = stemmed(w).trim();
      if (!k) continue;
      const ws = k.split(' ');
      if (q.includes(` ${k} `)) score += ws.length * 2 + 1;
      else if (ws.length > 1 && ws.every((x) => q.includes(` ${x} `))) loose = Math.max(loose, ws.length); // same words, other order or with a word between
    }
    score += loose;
    if (score) scored.push({ e, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.e);
}

// The text handed to the AI so it can explain the app accurately.
export const helpDigest = () => HELP.map((e) => `- ${e.title}: ${e.text}`).join('\n');
