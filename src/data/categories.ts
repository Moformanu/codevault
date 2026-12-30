export const CATEGORY_IDS = [
  'computer-fundamentals',
  'networking',
  'information-systems',
  'c-programming',
  'web-programming',
  'databases',
  'software-engineering',
  'system-design',
  'devops-cloud',
  'security',
  'testing',
  'git-tooling',
  'design-patterns',
] as const;

export type CategoryId = (typeof CATEGORY_IDS)[number];

export interface Category {
  id: CategoryId;
  name: string;
  shortName: string;
  description: string;
  /** Hex accent used for glows, charts and icon tiles. */
  accent: string;
  /** Lucide icon key, resolved in lib/categoryMeta.tsx. */
  icon: string;
}

export const CATEGORIES: Category[] = [
  {
    id: 'computer-fundamentals',
    name: 'Computer Fundamentals',
    shortName: 'Fundamentals',
    description: 'Hardware, operating systems, architecture, algorithms, data structures and complexity.',
    accent: '#22d3ee',
    icon: 'cpu',
  },
  {
    id: 'networking',
    name: 'Computer Networking',
    shortName: 'Networking',
    description: 'OSI, TCP/IP, routing, application protocols, wireless and cloud networking.',
    accent: '#a78bfa',
    icon: 'network',
  },
  {
    id: 'information-systems',
    name: 'Information Systems',
    shortName: 'Info Systems',
    description: 'Enterprise systems, SDLC, ERP and CRM, data flows, IT governance and business alignment.',
    accent: '#fbbf24',
    icon: 'layers',
  },
  {
    id: 'c-programming',
    name: 'C Programming',
    shortName: 'C',
    description: 'Pointers, memory management, structs, bitwise operations and low-level systems programming.',
    accent: '#fb923c',
    icon: 'terminal',
  },
  {
    id: 'web-programming',
    name: 'Web Programming',
    shortName: 'Web',
    description: 'HTML, CSS, JavaScript, browser internals, frameworks, APIs, performance and web security.',
    accent: '#60a5fa',
    icon: 'globe',
  },
  {
    id: 'databases',
    name: 'Databases & SQL',
    shortName: 'Databases',
    description: 'Relational modeling, SQL, normalization, indexes, transactions, query tuning and NoSQL.',
    accent: '#34d399',
    icon: 'database',
  },
  {
    id: 'software-engineering',
    name: 'Software Engineering',
    shortName: 'SW Eng',
    description: 'Process, requirements, Agile, architecture, quality, estimation and engineering teamwork.',
    accent: '#f472b6',
    icon: 'workflow',
  },
  {
    id: 'system-design',
    name: 'System Design',
    shortName: 'System Design',
    description: 'Scalability, reliability, caching, queues, consistency, trade-offs and real-world architectures.',
    accent: '#818cf8',
    icon: 'boxes',
  },
  {
    id: 'devops-cloud',
    name: 'DevOps & Cloud',
    shortName: 'DevOps',
    description: 'Linux, containers, CI/CD, orchestration, observability, infrastructure as code and cloud platforms.',
    accent: '#38bdf8',
    icon: 'cloud',
  },
  {
    id: 'security',
    name: 'Security',
    shortName: 'Security',
    description: 'AppSec, cryptography, authentication, network defense, OWASP and threat modeling.',
    accent: '#fb7185',
    icon: 'shield',
  },
  {
    id: 'testing',
    name: 'Testing & QA',
    shortName: 'Testing',
    description: 'Unit, integration and end-to-end testing, TDD, mocking, coverage and performance engineering.',
    accent: '#a3e635',
    icon: 'flask',
  },
  {
    id: 'git-tooling',
    name: 'Git & Tooling',
    shortName: 'Git',
    description: 'Git internals, branching, merging, rebasing, workflows and modern developer tooling.',
    accent: '#f97316',
    icon: 'git',
  },
  {
    id: 'design-patterns',
    name: 'Design Patterns',
    shortName: 'Patterns',
    description: 'Creational, structural and behavioral patterns, SOLID principles and architectural style.',
    accent: '#c084fc',
    icon: 'puzzle',
  },
];

export const CATEGORY_MAP: Record<CategoryId, Category> = Object.fromEntries(
  CATEGORIES.map((category) => [category.id, category]),
) as Record<CategoryId, Category>;

export function isCategoryId(value: string): value is CategoryId {
  return (CATEGORY_IDS as readonly string[]).includes(value);
}
