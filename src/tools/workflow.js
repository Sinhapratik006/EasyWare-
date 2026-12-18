import { area, check, lines, money, num, number, round, search, select, slugify, text } from './helpers.js';

const COMMIT_TYPES = [
  ['feat', 'feat – new feature'], ['fix', 'fix – bug fix'], ['docs', 'docs – documentation'], ['refactor', 'refactor – same behaviour, cleaner code'],
  ['perf', 'perf – faster'], ['test', 'test – tests'], ['build', 'build – build or dependencies'], ['ci', 'ci – pipelines'], ['chore', 'chore – everything else'],
];

const GIT_COMMANDS = `
Undo the last commit, keep the changes|git reset --soft HEAD~1
Change the last commit message|git commit --amend
Discard changes to one file|git restore <file>
Unstage a file|git restore --staged <file>
Undo a pushed commit safely|git revert <commit>
Create and switch to a branch|git switch -c <branch>
Delete a local branch|git branch -d <branch>
Delete a remote branch|git push origin --delete <branch>
Rename the current branch|git branch -m <new-name>
Save work without committing|git stash push -m "message"
Bring back stashed work|git stash pop
Copy one commit to this branch|git cherry-pick <commit>
Update a branch on top of main|git fetch origin && git rebase origin/main
Cancel a rebase|git rebase --abort
Cancel a merge|git merge --abort
See who changed each line|git blame <file>
Show history as a graph|git log --oneline --graph --all
Search history for text|git log -S "text"
Find the commit that broke something|git bisect start
Recover lost commits|git reflog
Stop tracking a file but keep it|git rm --cached <file>
Show what is staged|git diff --staged
Preview removing untracked files|git clean -nd
Create and push a tag|git tag v1.0.0 && git push origin v1.0.0
Force push without overwriting others|git push --force-with-lease`.trim().split('\n').map(line => line.split('|'));

const IGNORES = {
  node: ['Node.js', 'node_modules/\ndist/\nbuild/\ncoverage/\n.next/\n*.log'],
  python: ['Python', '__pycache__/\n*.py[cod]\n.venv/\nvenv/\n.pytest_cache/\n.mypy_cache/\n*.egg-info/\ndist/\nbuild/'],
  java: ['Java', '*.class\ntarget/\nbuild/\n.gradle/\n*.jar\n!gradle/wrapper/gradle-wrapper.jar'],
  go: ['Go', '/bin/\n*.exe\n*.test\n*.out'],
  rust: ['Rust', '/target/'],
  editors: ['Editors', '.idea/\n.vscode/*\n!.vscode/extensions.json\n*.swp'],
  system: ['Operating system', '.DS_Store\nThumbs.db'],
  secrets: ['Secrets', '.env\n.env.*\n!.env.example\n*.pem'],
};

const PEOPLE = ['Owner', 'Group', 'Others'];
const ACCESS = [['read', 4, 'r'], ['write', 2, 'w'], ['execute', 1, 'x']];

const bullets = (source, mark = '- ') => lines(source).map(l => l.trim()).filter(Boolean).map(l => mark + l).join('\n');
const closes = (issue) => issue.trim() && `Closes #${issue.trim().replace(/^#/, '')}`;

function speakingTime(words) {
  const seconds = Math.round((words / 130) * 60);
  return seconds < 60 ? `${seconds} seconds` : `${round(seconds / 60, 1)} minutes`;
}

export const git = [
  {
    id: 'commit-message', name: 'Commit message builder', desc: 'Write Conventional Commits messages',
    inputs: [
      select('type', 'Type', COMMIT_TYPES), text('scope', 'Scope (optional)', 'auth'), text('subject', 'Summary', 'add password reset'),
      area('body', 'Details (optional)', '', 4), text('breaking', 'Breaking change (optional)'), text('issue', 'Closes issue (optional)', '', '123'),
    ],
    run: ({ type, scope, subject, body, breaking, issue }) => {
      if (!subject.trim()) throw new Error('Enter a summary.');
      const head = `${type}${scope.trim() && `(${scope.trim()})`}${breaking.trim() && '!'}: ${subject.trim().replace(/\.$/, '')}`;
      const footer = [breaking.trim() && `BREAKING CHANGE: ${breaking.trim()}`, closes(issue)].filter(Boolean).join('\n');
      return [head, body.trim(), footer].filter(Boolean).join('\n\n');
    },
  },
  {
    id: 'branch-name', name: 'Branch name generator', desc: 'Make a tidy branch name from a ticket',
    inputs: [select('type', 'Type', ['feature', 'fix', 'hotfix', 'chore', 'docs']), text('ticket', 'Ticket (optional)', 'PROJ-142'), text('title', 'Title', 'Add password reset by email')],
    run: ({ type, ticket, title }) => {
      const slug = slugify(title).slice(0, 50).replace(/-+$/, '');
      if (!slug) throw new Error('Enter a title.');
      const name = `${type}/${[ticket.trim().replace(/[^\w-]+/g, '-'), slug].filter(Boolean).join('-')}`;
      return { rows: [['Branch', name], ['Command', `git switch -c ${name}`]] };
    },
  },
  {
    id: 'git-commands', name: 'Git command finder', desc: 'Find the command for what you want to do',
    inputs: [text('query', 'Search', '', 'e.g. undo or branch')],
    run: ({ query }) => search(GIT_COMMANDS, query),
  },
  {
    id: 'gitignore-generator', name: '.gitignore generator', desc: 'Combine rules for your stack',
    inputs: Object.entries(IGNORES).map(([key, [label]]) => check(key, label, ['node', 'system', 'secrets'].includes(key))),
    run: (values) => {
      const chosen = Object.keys(IGNORES).filter(key => values[key]);
      if (!chosen.length) throw new Error('Choose at least one.');
      return chosen.map(key => `# ${IGNORES[key][0]}\n${IGNORES[key][1]}`).join('\n\n');
    },
  },
  {
    id: 'chmod-calculator', name: 'chmod calculator', desc: 'Turn file permissions into a command',
    inputs: PEOPLE.flatMap(who => ACCESS.map(([name]) => check(`${who}-${name}`, `${who}: ${name}`, name !== 'write' || who === 'Owner'))),
    run: (values) => {
      const allowed = (who, name) => values[`${who}-${name}`];
      const mode = PEOPLE.map(who => ACCESS.reduce((sum, [name, bit]) => sum + (allowed(who, name) ? bit : 0), 0)).join('');
      const symbols = PEOPLE.map(who => ACCESS.map(([name, , letter]) => (allowed(who, name) ? letter : '-')).join('')).join('');
      return { rows: [['Number', mode], ['Symbols', symbols], ['Command', `chmod ${mode} <file>`]] };
    },
  },
  {
    id: 'pr-description', name: 'Pull request description', desc: 'Describe a change for reviewers',
    inputs: [
      area('why', 'Why is this needed?', 'Users could not reset their password.', 3), area('changes', 'What changed, one per line', 'Add reset email\nAdd reset page', 4),
      area('testing', 'How was it tested, one per line', 'Reset the password of a test account', 3), text('issue', 'Closes issue (optional)', '', '123'),
    ],
    run: ({ why, changes, testing, issue }) => {
      const sections = [['Why', why.trim()], ['Changes', bullets(changes)], ['Testing', bullets(testing)]];
      return [...sections.filter(([, body]) => body).map(([title, body]) => `## ${title}\n\n${body}`), closes(issue)].filter(Boolean).join('\n\n');
    },
  },
];

export const career = [
  {
    id: 'interview-answer', name: 'Interview answer builder', desc: 'Structure a story with the STAR method',
    inputs: [
      area('Situation', 'Situation: what was happening?', '', 3), area('Task', 'Task: what were you responsible for?', '', 3),
      area('Action', 'Action: what did you do?', '', 4), area('Result', 'Result: what changed?', '', 3),
    ],
    run: (values) => {
      const keys = ['Situation', 'Task', 'Action', 'Result'];
      const answer = keys.map(k => values[k].trim()).filter(Boolean).join(' ');
      if (!answer) return 'Fill in the boxes to build your answer.';
      const rows = [['Answer', answer], ['Speaking time', `About ${speakingTime(answer.split(/\s+/).length)}. Aim for 1 to 2 minutes.`]];
      const missing = keys.filter(k => !values[k].trim());
      if (missing.length) rows.push(['Still missing', missing.join(', ')]);
      if (values.Result.trim() && !/\d/.test(values.Result)) rows.push(['Tip', 'Add a number to the result if you can.']);
      return { rows };
    },
  },
  {
    id: 'salary-converter', name: 'Salary converter', desc: 'Yearly, monthly and hourly pay before tax',
    inputs: [num('amount', 'Pay', 1200000), select('period', 'Per', [['year', 'Year'], ['month', 'Month'], ['hour', 'Hour']]), num('hours', 'Hours per week', 40)],
    run: ({ amount, period, hours }) => {
      const weekly = number(hours, 'Hours per week', { min: 1, max: 168 });
      const yearly = number(amount, 'Pay', { min: 0 }) * { year: 1, month: 12, hour: weekly * 52 }[period];
      return { rows: [['Year', yearly], ['Month', yearly / 12], ['Week', yearly / 52], ['Hour', yearly / 52 / weekly]].map(([k, v]) => [k, money(v)]) };
    },
  },
  {
    id: 'freelance-rate', name: 'Freelance rate calculator', desc: 'The hourly rate needed to reach an income',
    inputs: [num('income', 'Target yearly income before tax', 60000), num('costs', 'Yearly business costs', 6000), num('weeks', 'Weeks off per year', 6), num('hours', 'Billable hours per week', 25)],
    run: ({ income, costs, weeks, hours }) => {
      const billable = (52 - number(weeks, 'Weeks off', { min: 0, max: 51 })) * number(hours, 'Billable hours', { min: 1, max: 168 });
      const rate = (number(income, 'Income', { min: 0 }) + number(costs, 'Costs', { min: 0 })) / billable;
      return { rows: [['Hourly rate', money(rate)], ['Day rate, 8 hours', money(rate * 8)], ['Billable hours per year', money(billable)]] };
    },
  },
  {
    id: 'task-estimator', name: 'Task estimator', desc: 'Three-point (PERT) estimate with a range',
    inputs: [num('best', 'Best case', 2), num('likely', 'Most likely', 4), num('worst', 'Worst case', 10), select('unit', 'Unit', ['hours', 'days', 'weeks'], 'days')],
    run: (values) => {
      const best = number(values.best, 'Best case', { min: 0 });
      const likely = number(values.likely, 'Most likely', { min: 0 });
      const worst = number(values.worst, 'Worst case', { min: 0 });
      if (best > likely || likely > worst) throw new Error('The estimates must go up from best to worst.');
      const mean = (best + 4 * likely + worst) / 6;
      const deviation = (worst - best) / 6;
      const range = (k) => `${round(Math.max(0, mean - k * deviation))} to ${round(mean + k * deviation)} ${values.unit}`;
      return { rows: [['Estimate', `${round(mean)} ${values.unit}`], ['Likely range (about 68%)', range(1)], ['Safer range (about 95%)', range(2)]] };
    },
  },
];
