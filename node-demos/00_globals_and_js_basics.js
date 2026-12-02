/**
 * CHO FA2 Academic Demonstration:
 *   - Lecture 49: Node.js Global Objects (global, process, __filename, __dirname)
 *   - Lectures 1–16 & 24: JavaScript Fundamentals (var/let/const, conversions,
 *     all 5 loops, function declarations/expressions, array mutation/HOFs,
 *     nested objects, destructuring, spread/rest, default parameters)
 */

'use strict';

// ===== LECTURE 49: NODE.JS GLOBAL OBJECTS =====
console.log('=== Lecture 49: Node.js Global Objects ===');
console.log('Node Version:', process.version, '| Platform:', process.platform);
console.log('Current Working Directory:', process.cwd());
console.log('__filename:', __filename);
console.log('__dirname:', __dirname);
global.taskflowDemoTag = '24CAI0303';
console.log('global.taskflowDemoTag:', global.taskflowDemoTag);
delete global.taskflowDemoTag;

// ===== LECTURES 1–4: VARIABLES, TYPES & CONVERSION =====
console.log('\n=== Lectures 1–4: Variables & Type Conversion ===');
var legacyVar = 'function-scoped';
let mutableScore = 85;
const courseCode = '24CAI0303';
const implicitCoercion = '5' + 2; // '52'
const implicitNumeric = '5' - 2;  // 3
const explicitNumber = Number('42');
const explicitString = String(100);
const explicitBool = Boolean(1);
console.log({ legacyVar, mutableScore, courseCode, implicitCoercion, implicitNumeric, explicitNumber, explicitString, explicitBool });

// ===== LECTURES 5–6: ALL 5 PRESCRIBED LOOPS =====
console.log('\n=== Lectures 5–6: All 5 Loop Types ===');
const items = ['JS', 'React', 'Node'];
let forSum = 0;
for (let i = 0; i < items.length; i += 1) {
    forSum += 1;
}
let whileCount = 0;
while (whileCount < 2) {
    whileCount += 1;
}
let doCount = 0;
do {
    doCount += 1;
} while (doCount < 1);

const ofVisited = [];
for (const item of items) {
    ofVisited.push(item);
}
const sampleObj = { code: '24CAI0303', credits: 4 };
const inKeys = [];
for (const key in sampleObj) {
    if (Object.prototype.hasOwnProperty.call(sampleObj, key)) {
        inKeys.push(`${key}=${sampleObj[key]}`);
    }
}
console.log({ forSum, whileCount, doCount, ofVisited, inKeys });

// ===== LECTURES 7–14: FUNCTIONS, ARRAYS & HIGHER-ORDER FUNCTIONS =====
console.log('\n=== Lectures 7–14: Functions, Array Methods & HOFs ===');
function multiplyDeclared(a, b = 2) {
    return a * b;
}
const addExpression = function (a, b) {
    return a + b;
};
const squareArrow = (n) => n * n;

const queue = ['A', 'B'];
queue.push('C');      // ['A', 'B', 'C']
const popped = queue.pop(); // 'C'
queue.unshift('Z');   // ['Z', 'A', 'B']
const shifted = queue.shift(); // 'Z'
const sliced = queue.slice(0, 1); // ['A']
const spliced = [...queue];
spliced.splice(1, 0, 'X'); // ['A', 'X', 'B']

const nums = [10, 5, 20];
const mapped = nums.map((n) => n * 2);
const filtered = nums.filter((n) => n >= 10);
const reduced = nums.reduce((acc, n) => acc + n, 0);
const sorted = [...nums].sort((a, b) => a - b);
console.log({
    declared: multiplyDeclared(4),
    expression: addExpression(3, 4),
    arrow: squareArrow(5),
    popped,
    shifted,
    sliced,
    spliced,
    mapped,
    filtered,
    reduced,
    sorted
});

// ===== LECTURES 15–16 & 24: NESTED OBJECTS, DESTRUCTURING, SPREAD & REST =====
console.log('\n=== Lectures 15–16 & 24: Objects, Destructuring, Spread & Rest ===');
const studentProfile = {
    name: 'Academic Demo',
    course: { code: '24CAI0303', title: 'Back End Engineering' }
};
const {
    name: studentName,
    course: { code: subjectCode },
    semester = 'FA2'
} = studentProfile;

function collectTags(primary, ...restTags) {
    return [primary, ...restTags];
}
console.log({ studentName, subjectCode, semester, tags: collectTags('MERN', 'Express', 'MongoDB') });
