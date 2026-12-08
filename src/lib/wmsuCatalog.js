// Official Western Mindanao State University (WMSU) academic colleges,
// constituent degree programs, and university support offices.

export const WMSU_COLLEGES = [
  {
    code: 'CCS',
    name: 'College of Computing Studies',
    courses: [
      'BS Computer Science',
      'BS Information Technology',
      'Associate in Computer Technology (ACT)',
    ],
  },
  {
    code: 'COE',
    name: 'College of Engineering',
    courses: [
      'BS Agricultural and Biosystems Engineering',
      'BS Chemical Engineering',
      'BS Civil Engineering',
      'BS Computer Engineering',
      'BS Electrical Engineering',
      'BS Electronics Engineering',
      'BS Environmental Engineering',
      'BS Geodetic Engineering',
      'BS Industrial Engineering',
      'BS Mechanical Engineering',
      'BS Sanitary Engineering',
    ],
  },
  {
    code: 'CSM',
    name: 'College of Science and Mathematics',
    courses: [
      'BS Biology',
      'BS Chemistry',
      'BS Mathematics',
      'BS Physics',
      'BS Statistics',
    ],
  },
  {
    code: 'CLA',
    name: 'College of Liberal Arts',
    courses: [
      'BS Accountancy',
      'BS Economics',
      'BS Psychology',
      'BA English',
      'BA History',
      'BA Political Science',
      'BA Mass Communication – Journalism',
      'BA Mass Communication – Broadcasting',
    ],
  },
  {
    code: 'CTE',
    name: 'College of Teacher Education',
    courses: [
      'Bachelor of Elementary Education (BEED)',
      'Bachelor of Secondary Education (BSED)',
      'Bachelor of Culture and Arts Education (BCAED)',
      'Bachelor of Early Childhood Education (BECEd)',
      'Bachelor of Special Needs Education (BSNEd)',
    ],
  },
  {
    code: 'CN',
    name: 'College of Nursing',
    courses: [
      'BS Nursing',
    ],
  },
  {
    code: 'CA',
    name: 'College of Architecture',
    courses: [
      'BS Architecture',
    ],
  },
  {
    code: 'CAg',
    name: 'College of Agriculture',
    courses: [
      'BS Agriculture',
      'BS Agribusiness',
      'Certificate of Agricultural Science',
    ],
  },
  {
    code: 'CFES',
    name: 'College of Forestry and Environmental Studies',
    courses: [
      'BS Forestry',
      'BS Environmental Science',
    ],
  },
  {
    code: 'CCJE',
    name: 'College of Criminal Justice Education',
    courses: [
      'BS Criminology',
    ],
  },
  {
    code: 'CHE',
    name: 'College of Home Economics',
    courses: [
      'BS Home Economics',
      'BS Food Technology',
      'BS Nutrition and Dietetics',
      'BS Hospitality Management',
    ],
  },
  {
    code: 'CPADS',
    name: 'College of Public Administration and Development Studies',
    courses: [
      'Bachelor of Public Administration',
    ],
  },
  {
    code: 'CSWCD',
    name: 'College of Social Work and Community Development',
    courses: [
      'BS Social Work',
      'BS Community Development',
    ],
  },
  {
    code: 'CAIS',
    name: 'College of Asian and Islamic Studies',
    courses: [
      'BA Islamic Studies',
      'BA Asian Studies',
    ],
  },
  {
    code: 'CSSPE',
    name: 'College of Sports Science and Physical Education',
    courses: [
      'Bachelor of Physical Education (BPED)',
      'BS Exercise and Sports Sciences',
    ],
  },
  {
    code: 'CL',
    name: 'College of Law',
    courses: [
      'Juris Doctor (JD)',
    ],
  },
  {
    code: 'CM',
    name: 'College of Medicine',
    courses: [
      'Doctor of Medicine (MD)',
    ],
  },
];

export const WMSU_OFFICES = [
  'Office of the University Registrar',
  'Office of Student Affairs',
  'Office of Student Financial Assistance',
  'University Library',
  'Information Technology Office',
  'University Health Services Unit',
  'Career and Placement Office',
];

export const COLLEGE_NAMES = WMSU_COLLEGES.map((c) => c.name);
export const ALL_ORIGINS = [...COLLEGE_NAMES, ...WMSU_OFFICES];

export function coursesForCollege(collegeName) {
  return WMSU_COLLEGES.find((c) => c.name === collegeName)?.courses || [];
}

export function collegeCode(collegeName) {
  return WMSU_COLLEGES.find((c) => c.name === collegeName)?.code || '';
}

export function formatOrigin(college, dept) {
  if (college && dept && college !== dept) return `${college} · ${dept}`;
  return college || dept || '';
}
