// scripts/test_parser.mjs
import { extractAttendanceFromTranscript } from '../utils/attendanceParser.js';

const tests = [
  {
    input: 'one two three four five absent',
    note: 'expect 1..4 present, 5 absent'
  },
  {
    input: 'twenty three absent',
    note: 'expect 23 absent (preserve 10..50)'
  },
  {
    input: 'fifty one absent',
    note: 'expect 5 present, 1 absent (51 splits to 5 1)'
  },
  {
    input: 'one two absent three four absent',
    note: 'expect 1 present, 2 absent, 3 present, 4 absent'
  },
  {
    input: '9 10 11 absent 12',
    note: '9 present, 10 present, 11 absent, 12 present'
  },
];

for (const t of tests) {
  const out = extractAttendanceFromTranscript(t.input, {});
  console.log('---');
  console.log('input:', t.input);
  console.log('note:', t.note);
  console.log('output:', JSON.stringify(out));
}
