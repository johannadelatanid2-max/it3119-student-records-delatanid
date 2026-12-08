import './style.css';
import { supabase } from './supabaseClient.js';

const $ = (id) => document.getElementById(id);
let rows = [];
let courses = [];
let departments = [];
let sessionVersion = 0;
let accessReady = false;

const say = (text) => {
  $('message').textContent = text;
};

function clearForm() {
  $('student-form').reset();
  $('student-id').value = '';
}

function render() {
  const term = $('search').value.trim().toLowerCase();
  $('list').replaceChildren();

  const visible = rows.filter((s) =>
    `${s.student_no} ${s.first_name} ${s.last_name}`
      .toLowerCase()
      .includes(term)
  );

  if (!visible.length) {
    const li = document.createElement('li');
    li.textContent = 'No matching records.';
    $('list').append(li);
  }

  for (const s of visible) {
    const c = courses.find((x) => String(x.course_id) === String(s.course_id));
    const d = departments.find(
      (x) => String(x.department_id) === String(c?.department_id)
    );

    const li = document.createElement('li');
    const text = document.createElement('span');
    text.textContent =
      `${s.student_no} | ${s.first_name} ${s.last_name}` +
      ` | Year ${s.year_level} | ${s.email}` +
      ` | ${c?.course_code ?? 'No course'}` +
      ` | ${d?.department_name ?? 'No department'}` +
      ` | Updated: ${s.updated_at}`;

    const edit = document.createElement('button');
    edit.type = 'button';
    edit.textContent = 'Edit';
    edit.onclick = () => {
      $('student-id').value = s.student_id;
      $('student-no').value = s.student_no;
      $('first-name').value = s.first_name;
      $('last-name').value = s.last_name;
      $('year').value = s.year_level;
      $('student-email').value = s.email;
      $('course').value = s.course_id ?? '';
      say('Editing record. Change a value, then Save student.');
      $('student-no').focus();
    };

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Delete';
    remove.onclick = async () => {
      if (!confirm(`Delete student ${s.student_no}?`)) return;
      const result = await supabase
        .from('students')
        .delete()
        .eq('student_id', s.student_id)
        .select('student_id');
      if (result.error) return say(result.error.message);
      if (!result.data.length) return say('Nothing deleted. Check access.');
      await load();
      say('Student deleted.');
    };

    li.append(text, edit, remove);
    $('list').append(li);
  }
}

async function load(version = sessionVersion) {
  const results = await Promise.all([
    supabase.from('students').select('*').order('last_name'),
    supabase.from('courses').select('*').order('course_code'),
    supabase.from('departments').select('*').order('department_name')
  ]);

  if (version !== sessionVersion) return;

  const error = results.find((r) => r.error)?.error;
  if (error) {
    say(error.message);
    return;
  }

  rows = results[0].data ?? [];
  courses = results[1].data ?? [];
  departments = results[2].data ?? [];

  const selected = $('course').value;
  $('course').replaceChildren(new Option('Choose a course', ''));
  for (const c of courses) {
    $('course').add(new Option(`${c.course_code} - ${c.course_name}`, c.course_id));
  }
  $('course').value = selected;

  render();
  say(`${rows.length} student record(s) loaded.`);
}

async function syncSession() {
  const version = ++sessionVersion;
  const { data, error } = await supabase.auth.getSession();
  if (version !== sessionVersion) return;

  accessReady = !!data.session && !error;
  $('app').hidden = !accessReady;
  $('login').hidden = accessReady;
  $('auth-message').textContent =
    error?.message ??
    (accessReady
      ? `Signed in as ${data.session.user.email}`
      : 'Sign in to continue.');

  rows = [];
  courses = [];
  departments = [];
  $('list').replaceChildren();
  $('course').replaceChildren();
  $('report').textContent = '';
  clearForm();

  if (accessReady) {
    await load(version);
  }
}

$('login').onsubmit = async (event) => {
  event.preventDefault();
  $('auth-message').textContent = 'Signing in...';

  const { data, error } = await supabase.auth.signInWithPassword({
    email: $('email').value.trim(),
    password: $('password').value
  });

  if (error) {
    $('auth-message').textContent = error.message;
    return;
  }

  if (!data.session) {
    $('auth-message').textContent =
      'Sign in did not return an active session. Check email confirmation or auth settings.';
    return;
  }

  await runSyncSession();
};

let syncingSession = false;

async function runSyncSession() {
  if (syncingSession) return;
  syncingSession = true;
  try {
    await syncSession();
  } finally {
    syncingSession = false;
  }
}

supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
    runSyncSession();
  }
});

runSyncSession();
